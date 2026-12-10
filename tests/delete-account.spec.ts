import { test, expect } from '@playwright/test';
import { hash } from 'bcrypt'; // match whatever your project uses: 'bcrypt' or 'bcryptjs'
import { prisma } from '../src/lib/prisma';

const email = `delete-test-${Date.now()}@example.com`;
const password = 'TestPassword123!';
let userId: number | undefined;

test.afterAll(async () => {
  // clean up if the test failed before the account was deleted
  if (userId !== undefined) {
    await prisma.savedSchedule.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
  }
  await prisma.$disconnect();
});

test('deleting an account removes saved schedules and signs the user out', async ({ page }) => {
  // create a test user who owns a saved schedule
  const user = await prisma.user.create({
    data: { email, password: await hash(password, 10) },
  });
  userId = user.id;

  const schedule = await prisma.savedSchedule.create({
    data: { userId: user.id, name: 'E2E delete test', pos: 0, plannedTerm: 'spring-2027' },
  });

  // sign in
  await page.goto('/auth/signin');
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/^password/i).fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/auth/signin'));

  // delete the account
  await page.goto('/delete-profile');
  await page.getByLabel('Enter your password to confirm').fill(password);
  await page.getByRole('button', { name: 'Delete my account' }).click();

  // success page is shown
  await expect(page).toHaveURL(/\/delete-profile-success$/);
  await expect(page.getByRole('heading', { name: 'Your account has been deleted' })).toBeVisible();

  // both records are gone
  expect(await prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
  expect(await prisma.savedSchedule.findUnique({ where: { id: schedule.id } })).toBeNull();

  // user is signed out: the protected page sends them to sign-in
  await page.goto('/delete-profile');
  await expect(page).toHaveURL(/\/auth\/signin/);

  // the session cookie is cleared (NextAuth names it next-auth.session-token or similar)
  await expect
    .poll(async () => (await page.context().cookies()).some((c) => c.name.includes('session-token')))
    .toBe(false);
});