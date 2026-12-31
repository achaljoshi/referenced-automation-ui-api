import { devices } from '@playwright/test';
import { createPlaywrightConfig, loadEnv } from '@automation/referenced-automation-utils';
import { defineBddConfig } from 'playwright-bdd';

// Every repo in the family runs Playwright the same way, defined once in
// utils - see createPlaywrightConfig's doc comment for every env var it reads.
// This repo is BDD-only (see docs/BDD_CONVERSION.md): every test is a Gherkin
// scenario. `bddgen` turns features/**/*.feature + features/steps/**/*.ts into
// runnable tests in .features-gen/ (the npm scripts run it first). The globs
// are recursive since the feature relocation (Phase 2): the SAS scenarios live
// in features/sas/ (their steps in features/steps/sas/), and the root features
// stay where they were.
//
// tests/auth.setup.ts is setup infrastructure, not a test suite (decision
// D2): the explicit `setup` project below runs only that file, and the `bdd`
// project depends on it. The BDD project does not start from the saved login;
// scenarios start anonymously and one that wants the setup project's login
// asks for it explicitly with "Given I start already logged in ...".
const bddTestDir = defineBddConfig({
  features: 'features/**/*.feature',
  steps: 'features/steps/**/*.ts',
  outputDir: '.features-gen',
});

// `npm run test:sapgui` sets SAP_GUI_REAL=true: the scenarios tagged @real-sap run against a real SAP GUI, everything else is left out
// (it uses the simulator's data). One worker: a real SAP GUI is one desktop.
const realSap = process.env.SAP_GUI_REAL === 'true';
if (realSap && loadEnv({ dir: __dirname }).getBoolean('SAP_GUI_SIMULATOR', false))
  throw new Error('SAP_GUI_REAL=true and SAP_GUI_SIMULATOR=true contradict each other: use `npm run test:sapgui` for a real SAP, `npm test` for the fake one.');

export default createPlaywrightConfig({
  dir: __dirname,
  name: '@automation/referenced-automation-ui-api',
  baseUrlKey: 'BASE_URL',
  overrides: {
    // Keep the output of passing tests too (CI already does). These specs attach SAP evidence screenshots even when they pass;
    // with 'failures-only' Playwright deletes a passing test's folder while the Allure reporter is still copying those files,
    // which fails the run with ENOENT although every test passed.
    preserveOutput: 'always',
    ...(realSap ? { workers: 1, fullyParallel: false } : {}),
    // Replace the factory's browser projects with the setup mechanism and the
    // single BDD project. The BDD project explicitly uses desktop Chromium and
    // keeps the SAP GUI attach mode the scenarios were written against.
    // For a real SAP, SAP_GUI_MODE decides and the sample login is not needed.
    projects: realSap
      ? [{ name: 'sapgui', testDir: bddTestDir, grep: /@real-sap\b/, use: { ...devices['Desktop Chrome'] } }]
      : [
          { name: 'setup', testMatch: /auth\.setup\.ts/ },
          {
            name: 'bdd',
            testDir: bddTestDir,
            dependencies: ['setup'],
            use: { ...devices['Desktop Chrome'], sapGuiMode: 'attach' } as Record<string, unknown>,
          },
        ],
  },
});
