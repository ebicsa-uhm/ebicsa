// Availability tests for pages that need a signed-in user.
// We import test/expect from OUR auth-utils (not @playwright/test) because it adds the getUserPage helper.
import { test, expect } from './auth-utils';

test.slow(); // dev mode compiles each page on first visit, so give tests extra time

// same idea as public-pages.spec.ts: one object per page
const SIGNED_IN_PAGES = [
  { name: 'Schedule Builder', path: '/schedule-builder', heading: 'Schedule Builder' },
  { name: 'My Schedules', path: '/my-schedules', heading: 'My Schedules' },
  { name: 'Change Password', path: '/auth/change-password', heading: 'Change Password' },
  { name: 'Sign Out', path: '/auth/signout', heading: 'Sign out?' }, // only OPENS the page; never clicks "Sign out", so john stays signed in for other tests
  { name: 'Profile', path: '/profile', heading: 'My Profile' }, // the Profile page's <h1> (src/app/profile/page.tsx)
];

for (const { name, path, heading } of SIGNED_IN_PAGES) {
  // { getUserPage } instead of { page }: we ask for the helper, and IT gives us a signed-in page
  test(`${name} page displays for a signed-in user`, async ({ getUserPage }) => {
    const page = await getUserPage('john@foo.com', 'changeme'); // signs in (or reuses john's saved login)
    await page.goto(`http://localhost:3000${path}`);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
  });
}