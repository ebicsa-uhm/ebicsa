import { test, expect } from '@playwright/test';
import { hash } from 'bcrypt'; // match whatever your project uses: 'bcrypt' or 'bcryptjs'
import { prisma } from '../src/lib/prisma';

const password = 'TestPassword123!';
// the server Playwright starts (match the port in playwright.config.ts's webServer section)
const BASE_URL = 'http://localhost:3000';
let userId: number | undefined;

test.afterAll(async () => {
  // clean up if the test failed before the account was deleted
  if (userId !== undefined) {
    await prisma.savedSchedule.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
  }
  await prisma.$disconnect();
});

test('deleting an account removes saved schedules and signs the user out', async ({ page }, testInfo) => {
  // unique per browser, so chromium/firefox/webkit running in parallel never collide on User.email @unique
  const email = `delete-test-${testInfo.project.name}-${Date.now()}@example.com`;

  // create a test user who owns a saved schedule
  const user = await prisma.user.create({
    data: { email, password: await hash(password, 10) },
  });
  userId = user.id;

  const schedule = await prisma.savedSchedule.create({
    data: { userId: user.id, name: 'E2E delete test', pos: 0, plannedTerm: 'spring-2027' },
  });

  // sign in
  await page.goto(`${BASE_URL}/auth/signin`);
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/^password/i).fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/auth/signin'));

  // delete the account
  await page.goto(`${BASE_URL}/delete-profile`);
  const deleteButton = page.getByRole('button', { name: 'Delete my account' });
  // Typed before the page finishes hydrating, the password never reaches the form state, so retry until the button enables.
  await expect(async () => {
    // Clear first: React ignores a fill that leaves the field's value unchanged.
    await page.getByLabel('Enter your password to confirm').fill('');
    await page.getByLabel('Enter your password to confirm').fill(password);
    await expect(deleteButton).toBeEnabled({ timeout: 1000 });
  }).toPass();
  await deleteButton.click();

  // success page is shown
  await expect(page).toHaveURL(/\/delete-profile-success$/);
  await expect(page.getByRole('heading', { name: 'Your account has been deleted' })).toBeVisible();

  // the session cookie is cleared (NextAuth names it next-auth.session-token or similar)
  await expect
    .poll(async () => (await page.context().cookies()).some((c) => c.name.includes('session-token')))
    .toBe(false);

  // both records are gone
  expect(await prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
  expect(await prisma.savedSchedule.findUnique({ where: { id: schedule.id } })).toBeNull();

  // user is signed out: the protected page sends them to sign-in
  await page.goto(`${BASE_URL}/delete-profile`);
  await expect(page).toHaveURL(/\/auth\/signin/);
});