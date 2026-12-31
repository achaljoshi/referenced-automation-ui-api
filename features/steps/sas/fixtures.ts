import { mergeTests } from '@playwright/test';
import { desktopTest, fixtures as sasFixtures } from '@automation/referenced-automation-sas';
import { test as uiApiTest } from '../fixtures';
import { SasWorld } from './world';

/**
 * The test the SAS scenarios (features/sas/) run in: this repo's one test (features/steps/fixtures.ts) merged with the sas
 * package's `desktopTest` (session, environment, safety policy, audit, logon guard, clean-up, evidence ...), so a SAS
 * scenario shares the run's `vars` with the UI/API/SAP steps and playwright-bdd picks this test for the features whose
 * steps are registered on it (features/steps/sas/steps.ts). Ported from the sas repo's features/support/baseTest.ts and
 * features/steps/fixtures.ts in the feature relocation (Phase 2).
 *
 * The desktop is pointed at the built-in stand-in, so the scenarios run on any machine - macOS and Linux included -
 * without SAS. For the real programs the scenarios of features/sas/real/ are opt-in (below) and the stand-in is not
 * forced: `SAS_REAL_TESTS=true` (the test:sas-real-* scripts) lets `desktopSimulator` follow SAS_DESKTOP_SIMULATOR -
 * the real programs, or the stand-in when that is set too, which is how the pipeline keeps them honest.
 */
const realSas = process.env.SAS_REAL_TESTS === 'true';

export const REAL_TESTS_OPT_IN =
  'the scenarios of the real SAS programs only run when asked for: use `npm run test:sas-real-smoke` or `npm run test:sas-real-samples` (they set SAS_REAL_TESTS=true), or SAS_DESKTOP_SIMULATOR=true to run them against the stand-in desktop';

/** The same rule as the sas repo's tests/support/realOptIn.ts (test support there, so it is not shipped in the package). */
function realTestsSkipReason(facts: { realTests?: string | undefined; simulated: boolean }): string | undefined {
  if (facts.simulated) return undefined;
  return /^(1|true|yes)$/i.test((facts.realTests ?? '').trim()) ? undefined : REAL_TESTS_OPT_IN;
}

// Playwright's types do not offer `auto` for a fixture that is overridden, but the override of `desktopGate` must stay automatic.
const AUTOMATIC = { auto: true } as unknown as { scope: 'test' };

export const test = mergeTests(uiApiTest, desktopTest).extend<{ world: SasWorld; realOptIn: void }>({
  world: async ({}, use) => {
    await use(new SasWorld());
  },

  desktopSimulator: [
    async ({}, use) => {
      await use(realSas ? undefined : true);
    },
    { scope: 'worker' },
  ],

  // The logon-failure marker and the list of created objects of the SAS scenarios live under test-results, which Playwright empties
  // at the start of every run: a rejected logon of one run can then never stop the next run (the real default is .sas-state).
  sasSettings: [
    async ({}, use) => {
      await use({ SAS_STATE_DIR: 'test-results/sas-state-bdd' });
    },
    { scope: 'worker' },
  ],

  // OPT-IN for the scenarios of features/sas/real/ (tagged @real-*): they log on to the real Management Console and
  // Enterprise Guide, so every one of them is SKIPPED, with the reason, unless the run asked for them. The guard is an
  // AUTOMATIC fixture of this test, so a feature file added to that folder cannot forget it. In the default run the
  // stand-in is forced for the other SAS scenarios, so "simulated" here means the run itself asked for the stand-in
  // (SAS_DESKTOP_SIMULATOR=true), exactly as in the sas repo, where the real project's test never forced it.
  realOptIn: [
    async ({ $tags }, use, testInfo) => {
      if ($tags.some((tag) => tag.startsWith('@real-'))) {
        const skipReason = realTestsSkipReason({ realTests: process.env.SAS_REAL_TESTS, simulated: process.env.SAS_DESKTOP_SIMULATOR === 'true' });
        testInfo.skip(skipReason !== undefined, skipReason ?? '');
      }
      await use();
    },
    { auto: true },
  ],

  // The same gate as `desktopTest`'s, after the opt-in - and lifted for a scenario tagged @sas-cli (and not @sas-desktop): the command
  // line needs no desktop, so it runs on Windows, macOS and Linux, as `sasTest` does.
  desktopGate: [
    async ({ realOptIn, $tags, desktopSettings }, use, testInfo) => {
      void realOptIn;
      if ($tags.includes('@sas-cli') && !$tags.includes('@sas-desktop')) return use();
      const can = sasFixtures.canRunDesktop(desktopSettings);
      testInfo.skip(!can.ok, can.ok ? undefined : can.reason);
      await use();
    },
    AUTOMATIC,
  ],
});
