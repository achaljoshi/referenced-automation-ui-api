import { ApiClient, MockServer, mockApiRoute, registerApiSteps, type ApiResponse } from '@automation/referenced-automation-api';
import { createPlaywrightConfig, getCorrelationId, loadEnv, logger, placeholders, withCorrelationId } from '@automation/referenced-automation-utils';
import { request as playwrightRequest, type APIRequestContext } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { test } from './fixtures';

const { When, Then, After } = createBdd(test);

// Thin import checks (the old tests/utilsMethods.spec.ts, Category B, and tests/apiMethods.spec.ts,
// Category E candidate that the Phase 3 coverage check converted as B): not re-tests of the utils / API
// packages - they have their own suites - but proof that the pieces THIS repo composes resolve from the
// installed packages and still work, so a mismatched install fails here with a clear name.
function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

// ---- utils: what this repo builds on ----

Then('the utils config factory, logger and config reader are exported functions', async () => {
  check(typeof createPlaywrightConfig === 'function', 'createPlaywrightConfig should be a function');
  check(typeof loadEnv === 'function', 'loadEnv should be a function');
  check(typeof logger.info === 'function', 'logger.info should be a function');
});

Then('a scenario variable interpolates a uuid placeholder', async () => {
  const interpolated = new placeholders.ScenarioVariables().interpolate('id-{{uuid}}');
  check(/^id-[0-9a-f-]{36}$/.test(interpolated), `expected "id-<uuid>", got "${interpolated}"`);
});

Then('a correlation id is visible inside its scope', async () => {
  check((await withCorrelationId('abc-123', () => getCorrelationId())) === 'abc-123', 'getCorrelationId should return the id set by withCorrelationId');
});

// ---- api: what this repo builds on ----

interface ApiContractState {
  server?: MockServer;
  context?: APIRequestContext;
  response?: ApiResponse;
}

let apiState: ApiContractState = {};

After(async () => {
  await apiState.context?.dispose().catch(() => undefined);
  await apiState.server?.stop().catch(() => undefined);
  apiState = {};
});

Then('the API package exports mockApiRoute and registerApiSteps as functions', async () => {
  check(typeof mockApiRoute === 'function', 'mockApiRoute should be a function');
  check(typeof registerApiSteps === 'function', 'registerApiSteps should be a function');
});

When('an ApiClient on its own request context requests {string} from a started MockServer', async ({}, path: string) => {
  const server = new MockServer();
  await server.start();
  apiState.server = server;
  server.get('/ping', () => ({ pong: true }));
  apiState.context = await playwrightRequest.newContext();
  apiState.response = await new ApiClient(apiState.context, server.baseUrl).get(path);
});

Then('the mock server response status is {int}', async ({}, status: number) => {
  if (!apiState.response) throw new Error('No MockServer response: run the ApiClient request step first');
  apiState.response.expectStatus(status);
});

Then('the mock server response field {string} is true', async ({}, field: string) => {
  if (!apiState.response) throw new Error('No MockServer response: run the ApiClient request step first');
  check(apiState.response.get(field) === true, `response field "${field}" should be true`);
});
