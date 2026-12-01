// Tests the Schedule Builder's save form with legal inputs: pick a course, generate, save,
// then check the schedule shows up in My Schedules (which proves it was written to the database).
import { test, expect } from './auth-utils'; // OUR version of test, which adds the getUserPage sign-in helper

test.slow(); // dev mode compiles pages on first visit, so give the test extra time

test('signed-in user can build and save a schedule', async ({ getUserPage }) => {
  const page = await getUserPage('john@foo.com', 'changeme'); // saving needs an account
  // unique name so we can find THIS run's schedule later (john gets one new schedule per run in your local DB)
  const scheduleName = `Playwright ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  await page.goto('http://localhost:3000/schedule-builder');
  // same fix as onboarding: wait for React to attach to the page before typing or clicking,
  // otherwise "Generate Schedule" could do a plain browser form submit and reload the page
  await page.waitForLoadState('networkidle');

  // 1. search for ICS 311 (one open section, MW 2:00 PM, which fits the default 8 AM to 9 PM window)
  await page.getByLabel('Find a course').fill('ICS 311');
  // the suggestions list only appears once React is running, so this also double-checks that the page is ready
  const suggestion = page.getByLabel('Course suggestions').getByRole('button', { name: /ICS 311/ });
  await expect(suggestion).toBeVisible();
  await suggestion.click();

  // 2. a popup asks about per-course preferences; keep the defaults
  await page.getByRole('button', { name: 'No, keep default' }).click();
  // ICS 311 should now be listed as a selected course (each one gets a "Remove ICS 311" button)
  await expect(page.getByRole('button', { name: 'Remove ICS 311' })).toBeVisible();

  // 3. generate, then close the "Schedules loaded" popup
  await page.getByRole('button', { name: 'Generate Schedule' }).click();
  await expect(page.getByText('Schedules loaded')).toBeVisible(); // waits through the short loading spinner
  await page.getByRole('button', { name: 'View schedules' }).click();

  // 4. save it with our unique name
  await page.getByRole('button', { name: 'Save Schedule' }).click();
  const nameBox = page.getByLabel('Schedule name (optional)');
  await nameBox.fill(scheduleName);
  await expect(nameBox).toHaveValue(scheduleName); // make sure the name stuck before confirming
  await page.getByRole('button', { name: 'Confirm Save' }).click();
  await expect(page.getByText('Saved successfully!')).toBeVisible();

  // 5. open My Schedules. The link opens THIS schedule, and its name becomes the preview's <h2>.
  // (level: 2 matters: the name also appears as a button in the saved list, but only once as a heading)
  await page.getByRole('link', { name: 'Open My Schedules' }).click();
  await expect(page).toHaveURL(/\/my-schedules/);
  await expect(page.getByRole('heading', { name: scheduleName, level: 2 })).toBeVisible();
});