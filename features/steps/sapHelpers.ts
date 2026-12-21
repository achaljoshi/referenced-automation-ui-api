import { byControlId, waitForUI5Ready } from '@automation/referenced-automation-sap';
import { actions } from '@automation/referenced-automation-ui';
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { test } from './fixtures';

const { When, Then } = createBdd(test);

// The SAP package's UI5 web helpers, isolated (the old tests/sapHelpers.spec.ts, Category A): the steps
// open the sample app's UI5-style page with the shared "I open the page" step, and these steps drive
// byControlId / waitForUI5Ready directly, the way the spec did.
When('I click the element found by control id {string}', async ({ page, vars }, controlId: string) => {
  await actions.click(byControlId(page, vars.interpolate(controlId)));
});

When('I wait for UI5 to be ready', async ({ page }) => {
  await waitForUI5Ready(page);
});

Then('the element found by control id {string} is visible with the element id {string}', async ({ page, vars }, controlId: string, elementId: string) => {
  const element = byControlId(page, vars.interpolate(controlId));
  await expect(element).toBeVisible();
  expect(await element.getAttribute('id')).toBe(vars.interpolate(elementId));
});

Then('the busy overlay is hidden', async ({ page }) => {
  await expect(page.locator('#busy-overlay')).toBeHidden();
});
