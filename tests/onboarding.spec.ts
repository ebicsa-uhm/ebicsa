// Tests the Onboarding FORM with legal inputs: a brand-new user signs up, fills it in, and it saves.
// New user every run, because once a profile is complete /onboarding redirects to "/" (so john would only work once).
import { test, expect } from '@playwright/test';

test.slow();

test('new user can sign up and complete onboarding', async ({ page }) => {
  // Date.now() alone could repeat when Chromium, Firefox, and WebKit run at the same millisecond,
  // so add a few random letters too. Math.random().toString(36) = random letters/digits, .slice(2, 8) keeps 6 of them
  const email = `onboard-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@hawaii.edu`;

  // 1. sign up
  await page.goto('http://localhost:3000/auth/signup');
  await page.getByLabel('UH email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('changeme'); // exact so it doesn't also match "Confirm password"
  await page.getByLabel('Confirm password').fill('changeme');
  await page.getByRole('button', { name: 'Create account' }).click();

  // 2. signup sends new users to onboarding
  await expect(page).toHaveURL(/\/onboarding/);
  await expect(page.getByRole('heading', { name: 'Tell us about you' })).toBeVisible();

  // 3. fill in the form with legal inputs
  // wait until the page stops loading files, so React is attached to the form before we touch it.
  // without this, Playwright can click Continue before React loads (found this by testing it and failing lol), and the browser just reloads the page
  await page.waitForLoadState('networkidle');

  const nameBox = page.getByLabel('Name', { exact: true });
  const majorBox = page.getByLabel('Major');
  const termBox = page.getByLabel('Expected graduation term');

  await nameBox.fill('Test Student');
  // selectOption({ index: 1 }) picks the 2nd option. Index 0 is the disabled "Choose..." placeholder
  await majorBox.selectOption({ index: 1 });
  await termBox.selectOption({ index: 1 });

  // make sure the values actually stuck before submitting (if React reset the form, we'd find out HERE, with a clear error)
  await expect(nameBox).toHaveValue('Test Student');
  await expect(majorBox).not.toHaveValue('');  // '' is the placeholder's value, so "not ''" = a real major is chosen
  await expect(termBox).not.toHaveValue('');

  await page.getByRole('button', { name: 'Continue' }).click();

  // 4. after saving, the form sends you home
  await expect(page).toHaveURL('http://localhost:3000/');

  // 5. prove it was REALLY saved to the database: a complete profile makes /onboarding redirect home
  await page.goto('http://localhost:3000/onboarding');
  await expect(page).toHaveURL('http://localhost:3000/');
});