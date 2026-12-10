import { test, expect } from '@playwright/test';

const PROTECTED_PAGES = ['/schedule-builder', '/my-schedules'];

for (const path of PROTECTED_PAGES) {
  test(`Signed-out visit to ${path} redirects to sign in`, async ({ page }) => {
    await page.goto(`http://localhost:3000${path}`);
    await expect(page).toHaveURL(/\/auth\/signin\?callbackUrl=/);
    const url = new URL(page.url());
    expect(url.searchParams.get('callbackUrl')).toBe(path);
  });
}