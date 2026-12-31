import { createBdd } from 'playwright-bdd';
import { desktop, registerDesktopSteps } from '@automation/referenced-automation-sas';
import { installRecorderExtras } from './extras';
import { test } from './fixtures';
import { registerRealSteps } from './realSteps';
import { registerSasSteps } from './sasSteps';

// The business-readable SAS desktop vocabulary ("SAS Management Console is open and I am logged on", "I open the ...
// plug-in", "the program ... finished without errors") lives in the sas package (registerDesktopSteps) and is shared by
// every consumer; the data steps are registered once, on this repo's own test (features/steps/steps.ts), and reach the
// SAS scenarios through the merged test. This folder's own steps - the ones that say "spelled exactly like that", what
// the safety policy does, and the real-machine samples - are in sasSteps.ts and realSteps.ts, ported from the sas repo's
// features/support in the feature relocation (Phase 2).
const { Given, When, Then, Before } = createBdd(test);
registerDesktopSteps({ Given, When, Then });
registerSasSteps({ Given, When, Then });
registerRealSteps({ Given, When, Then });

// The committed generated features were recorded against a stand-in with the recorder's extras (a "New User..." dialog in the
// fake Management Console, a "Tip of the Day" dialog in the fake Enterprise Guide: ./extras.ts). Scenarios tagged @generated
// get the same stand-in, so the features run exactly as they were recorded.
const extrasInstalled = new WeakSet<object>();
Before({ tags: '@generated' }, async ({ fakeDesktop }: { fakeDesktop: desktop.FakeSasDesktop | undefined }) => {
  if (fakeDesktop && !extrasInstalled.has(fakeDesktop)) {
    extrasInstalled.add(fakeDesktop);
    installRecorderExtras(fakeDesktop);
  }
});
