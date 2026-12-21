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
  const handle = await recordApiTraffic(page, '**/api/profile', file);
  await page.goto('/profile.html');
  await handle.save();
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

Given('the API recording {string} is replayed for {string}', async ({ page, apiClient }, name: string, pattern: string) => {
  const file = await ensureNamedRecording(page, apiClient, name);
  state.replay = await playApiRecording(page, file, pattern);
});

Then('the replay has no unmatched requests', async () => {
  if (!state.replay) throw new Error('No replay has been started yet');
  if (state.replay.unmatched.length > 0) throw new Error(`the replay had unmatched requests: ${state.replay.unmatched.join(', ')}`);
});
