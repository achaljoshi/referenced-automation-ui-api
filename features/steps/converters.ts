import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { test } from './fixtures';

const { When, Then, Before } = createBdd(test);

// The converter drift guard (the old tests/converters.spec.ts, Category D / decision D3): run the two
// converters the way a user runs them and compare what they produce with the committed generated
// features. The converters live in the installed packages' dist/cli, as before.
const root = path.join(__dirname, '..', '..');
const bin = (pkg: string, file: string) => path.join(root, 'node_modules', '@automation', pkg, 'dist', 'cli', file);
const CLIS: Record<string, string> = {
  'ui-codegen-to-playwright': bin('referenced-automation-ui', 'codegenToTests.js'),
  'api-curl-to-playwright': bin('referenced-automation-api', 'curlToTests.js'),
};
const squash = (code: string) => code.replace(/[\s,]+/g, '');

interface ConverterState {
  status: number | null;
  stdout: string;
  stderr: string;
  generated?: string;
  scratch?: string;
}

let state: ConverterState = { status: null, stdout: '', stderr: '' };

Before(async () => {
  state = { status: null, stdout: '', stderr: '' };
});

function run(script: string, args: string[]): void {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8' });
  state.status = result.status;
  state.stdout = result.stdout ?? '';
  state.stderr = result.stderr ?? '';
}

When('I run the converter {string} on {string} with --stdout', async ({}: object, converter: string, input: string) => {
  const script = CLIS[converter];
  if (!script) throw new Error(`Unknown converter "${converter}". Use one of: ${Object.keys(CLIS).join(', ')}`);
  // --test-import is kept from the old spec invocation: the converted converters accept it for
  // compatibility and it no longer changes the (feature) output.
  run(script, [input, '--stdout', '--test-import', '../../support/generatedTest']);
});

When('I run the API converter on {string} into a scratch folder', async ({}: object, input: string) => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-api-convert-'));
  state.scratch = scratch;
  run(CLIS['api-curl-to-playwright'] as string, [input, '--out', scratch, '--test-import', '../../support/generatedTest']);
  const made = fs.readdirSync(scratch).filter((file) => file.endsWith('.feature'));
  if (made.length === 1) state.generated = fs.readFileSync(path.join(scratch, made[0] as string), 'utf8');
});

Then('the converter run succeeded', async () => {
  expect(state.status, state.stderr).toBe(0);
});

Then('the converter output equals the committed file {string}', async ({}: object, committed: string) => {
  expect(squash(state.stdout)).toBe(squash(fs.readFileSync(path.join(root, committed), 'utf8')));
});

Then('the generated feature equals the committed file {string}', async ({}: object, committed: string) => {
  if (state.generated === undefined) throw new Error('No generated feature was read: run the API converter into a scratch folder first');
  expect(squash(state.generated)).toBe(squash(fs.readFileSync(path.join(root, committed), 'utf8')));
});

Then('the generated feature reads the password from the environment instead of writing it', async () => {
  if (state.generated === undefined) throw new Error('No generated feature was read: run the API converter into a scratch folder first');
  // The password in the curl command is read from API_PASSWORD, never written into the feature;
  // the deliberate wrong password of the second command stays inline, as the curl file marks it.
  expect(state.generated).toContain('{{env:API_PASSWORD}}');
  expect(state.generated).not.toMatch(/"password":\s*"secret"/);
});

Then('the converter notes contain {string}', async ({}: object, text: string) => {
  expect(state.stderr).toContain(text);
});

Then('the converter failed with a message matching {string}', async ({}: object, pattern: string) => {
  expect(state.stderr).toMatch(new RegExp(pattern));
});
