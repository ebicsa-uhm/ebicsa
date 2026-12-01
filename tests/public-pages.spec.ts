// Availability tests for the pages anyone can see WITHOUT signing in.
// Each test opens one page and checks that its main heading (<h1>) shows up.
import { test, expect } from '@playwright/test'; // plain Playwright: no sign-in needed here

test.slow(); // triples the time limit: in dev mode each page compiles the first time it's visited

// One object per page: a name for the test report, the URL path, and the heading that proves the page loaded.
// heading can be plain text (matches if the heading CONTAINS it) or a /regex/
const PUBLIC_PAGES = [
  { name: 'Landing', path: '/', heading: /Plan your ICS degree/ },     // regex, because this h1 is split up by <br> and <span> tags
  { name: 'Sign In', path: '/auth/signin', heading: 'Welcome back' },
  { name: 'Sign Up', path: '/auth/signup', heading: 'Create your account' },
  { name: 'Courses', path: '/courses', heading: 'Search ICS Courses' },
];

// for...of runs the block once per page, so we get 4 separate tests from one piece of code
for (const { name, path, heading } of PUBLIC_PAGES) {
  test(`${name} page displays`, async ({ page }) => {
    await page.goto(`http://localhost:3000${path}`); // open the page
    // level: 1 = only look at <h1> headings. Sign In and Sign Up also have a big <h2>, so this avoids matching the wrong one
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
  });
}