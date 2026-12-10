// Tests the Profile page's forms with legal inputs: save name/major/grad term, tick an ICS course, add a non-ICS course,
// then reload to prove all of it was written to the database.
// New user every run (like onboarding.spec.ts), because Chromium, Firefox, and WebKit run at the same time and would overwrite john's profile
import { test, expect } from '@playwright/test'; // plain Playwright: we sign up a new user ourselves, so we don't need getUserPage

test.slow(); // dev mode compiles pages on first visit, so give the test extra time

test('signed-in user can update their profile and completed courses', async ({ page }) => {
  // unique email per run AND per browser: same trick as onboarding.spec.ts
  const email = `profile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@hawaii.edu`;

  // 1. sign up (signup signs you in and sends you to /onboarding, which we skip: /profile doesn't require it)
  await page.goto('http://localhost:3000/auth/signup');
  await page.getByLabel('UH email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('changeme'); // exact so it doesn't also match "Confirm password"
  await page.getByLabel('Confirm password').fill('changeme');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/onboarding/, { timeout: 15_000 }); // signup hashes the password + signs in + compiles /onboarding, which can take over the default 5s

  // 2. open the Profile page and wait for React to attach (same reason as in onboarding.spec.ts)
  await page.goto('http://localhost:3000/profile');
  await expect(page.getByRole('heading', { name: 'My Profile', level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');

  // 3. fill in the profile form with legal inputs and save
  const nameBox = page.getByLabel('Name', { exact: true });   // exact so it doesn't match other labels containing "name"
  const majorBox = page.getByLabel('Major');
  const termBox = page.getByLabel('Expected graduation term');
  await nameBox.fill('Profile Tester');
  await majorBox.selectOption({ index: 1 });                  // index 0 is the disabled "Choose your major" placeholder
  await termBox.selectOption({ index: 1 });
  await expect(nameBox).toHaveValue('Profile Tester');        // make sure the value stuck before saving
  await page.getByRole('button', { name: 'Save changes' }).click();
  // the form lists every field it saved, so this proves all 3 were sent
  await expect(page.getByText('Saved name, major, expected graduation term!')).toBeVisible();

  // 4. tick ICS 111. The ICS courses are grouped by level in an accordion that starts collapsed,
  // and collapsed checkboxes are hidden from getByRole, so open the 100-Level section first.
  // Checkbox labels look like "ICS 111 · Introduction to Computer Science I", so match the start with a regex
  const level100 = page.getByRole('button', { name: '100-Level' });
  const ics111 = page.getByRole('checkbox', { name: /^ICS 111 ·/ });
  await level100.click();
  await expect(ics111).toBeVisible();                         // the section finished opening
  await ics111.check();                                       // check() clicks it AND fails if it doesn't end up ticked
  await expect(ics111).toBeEnabled();                         // the box is disabled while saving, so "enabled again" = the save finished

  // 5. add a non-ICS course by code. Typed messy on purpose: the server should clean "math241" into "MATH 241"
  await page.getByLabel('Course code').fill('math241');
  await page.getByRole('button', { name: 'Add', exact: true }).click(); // exact so it doesn't match other buttons containing "Add"
  await expect(page.getByText('MATH 241', { exact: true })).toBeVisible();

  // 6. reload: if everything above was REALLY saved to the database, it's all still here
  await page.reload();
  await expect(page.getByRole('heading', { name: 'My Profile', level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');                 // wait for React to attach so the accordion click works
  await expect(nameBox).toHaveValue('Profile Tester');
  await expect(majorBox).not.toHaveValue('');                 // '' = the placeholder, so "not ''" = a major is saved
  await expect(termBox).not.toHaveValue('');
  await level100.click();                                     // the reload collapsed the accordion again
  await expect(ics111).toBeChecked();
  await expect(page.getByText('MATH 241', { exact: true })).toBeVisible();
});
