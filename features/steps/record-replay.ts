import * as fs from 'node:fs';
import * as path from 'node:path';
import { playApiRecording, recordApiTraffic, type ApiRecording, type PlayApiRecordingHandle, type RecordApiTrafficHandle } from '@automation/referenced-automation-api';
import type { Page } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { test } from './fixtures';

const { Given, When, Then, Before, After } = createBdd(test);

// Record-and-play across the two vocabularies (plan §5a, the Phase 3 hybrid proof): the API package's
// recordApiTraffic captures the traffic the sample app serves while the hybrid UI+API flow runs, and
// playApiRecording later answers the page's API calls from that recording inside a purely UI scenario.
// Named recordings live under test-results/bdd-recordings/ so a later scenario can replay what an
// earlier scenario saved (the api repo's record-replay steps set this pattern).
interface HybridRecordingState {
  recordHandle?: RecordApiTrafficHandle;
  recordingFile?: string;
  replay?: PlayApiRecordingHandle;
}

let state: HybridRecordingState = {};

Before(async () => {
  state = {};
});

After(async () => {
  state = {};
});

function namedRecordingFile(name: string): string {
  return path.join(process.cwd(), 'test-results', 'bdd-recordings', `${name}.json`);
}

async function readRecording(file: string): Promise<ApiRecording> {
  return JSON.parse(await fs.promises.readFile(file, 'utf-8')) as ApiRecording;
}

/** Produces the named recording the same way the record scenario does, when a replay scenario runs before it. */
async function ensureNamedRecording(page: Page, apiClient: { post: (path: string, options: { json: unknown }) => Promise<{ expectStatus: (status: number) => void }> }, name: string): Promise<string> {
  const file = namedRecordingFile(name);
  if (fs.existsSync(file)) return file;
  (await apiClient.post('/login', { json: { username: 'ada', password: process.env.HYBRID_PASSWORD ?? 'secret' } })).expectStatus(200);
  // Record on a throwaway page of the same (now signed-in) context: the recording route stays on
  // that page, so it cannot collide with the replay route the scenario installs on its own page.
  const productionPage = await page.context().newPage();
  try {
    const handle = await recordApiTraffic(productionPage, '**/api/profile', file);
    await productionPage.goto('/profile.html');
    // Wait until the recorded fetch has flowed through the recording handler (the name renders only
    // once the handler has fulfilled it): saving earlier races the in-flight handler, whose late
    // fulfill then fails against the already-unrouted route.
    await productionPage.locator('#profile-name', { hasText: 'Ada Lovelace' }).waitFor();
    await handle.save();
  } finally {
    await productionPage.close();
  }
  return file;
}

When('I start recording the page traffic for {string} as the recording {string}', async ({ page }, pattern: string, name: string) => {
  state.recordingFile = namedRecordingFile(name);
  state.recordHandle = await recordApiTraffic(page, pattern, state.recordingFile);
});

When('I save the API recording', async () => {
  if (!state.recordHandle) throw new Error('No recording has been started yet');
  await state.recordHandle.save();
});

Then('the saved recording has {int} entry for {string} with status {int}', async ({}, count: number, pathPart: string, status: number) => {
  if (!state.recordingFile) throw new Error('No recording has been started yet');
  const recording = await readRecording(state.recordingFile);
  if (recording.entries.length !== count) throw new Error(`expected the saved recording to have ${count} entry, got ${recording.entries.length}`);
  const entry = recording.entries[0];
  if (!entry) throw new Error('the saved recording has no entries');
  if (!entry.url.endsWith(pathPart)) throw new Error(`expected the recorded entry to be for "${pathPart}", got "${entry.url}"`);
  if (entry.status !== status) throw new Error(`expected the recorded entry status to be ${status}, got ${entry.status}`);
});

/** Reads a recording that another scenario may be writing at this moment (the scenarios of one
 *  feature can run in parallel workers): a half-written file is retried, not failed. */
async function loadRecordingWithRetry(file: string): Promise<ApiRecording> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      return await readRecording(file);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  throw lastError;
}

Given('the API recording {string} is replayed for {string}', async ({ page, apiClient, sessions }, name: string, pattern: string) => {
  const file = await ensureNamedRecording(page, apiClient, name);
  const recording = await loadRecordingWithRetry(file);
  // Replay against THIS landscape's host: the recording was saved against the sample server of
  // whichever worker recorded it, and each worker's server sits on its own port, so the recorded
  // origins are rewritten to the current server before replaying - the same portability a recording
  // reused against another environment's host would need. The replay reads a per-process copy, so a
  // parallel scenario re-saving the shared file cannot change what this scenario replays.
  const origin = sessions.server.baseUrl.replace(/\/$/, '');
  for (const entry of recording.entries) entry.url = entry.url.replace(/^https?:\/\/[^/]+/, origin);
  const replayFile = path.join(path.dirname(file), `${name}-${process.pid}.replay.json`);
  await fs.promises.writeFile(replayFile, JSON.stringify(recording, null, 2));
  state.replay = await playApiRecording(page, replayFile, pattern);
});

Then('the replay has no unmatched requests', async () => {
  if (!state.replay) throw new Error('No replay has been started yet');
  if (state.replay.unmatched.length > 0) throw new Error(`the replay had unmatched requests: ${state.replay.unmatched.join(', ')}`);
});
