import type { Page } from '@playwright/test';
import { expect, test } from './auth-utils';

class CoursePreferences {
  constructor(readonly page: Page) {}

  async add(code: string) {
    await this.page.getByLabel('Find a course').fill(code);
    await this.page.getByLabel('Course suggestions').getByRole('button', { name: new RegExp(code) }).click();
    await this.page.getByRole('button', { name: 'Edit preferences', exact: true }).click();
    return this.page.getByRole('dialog', { name: `Edit ${code} preferences` });
  }

  apply() {
    return this.page.getByRole('button', { name: 'Apply preferences' }).click();
  }
}

test('course preferences use open sections and allow asynchronous courses without weekdays', async ({ getUserPage }) => {
  test.slow();
  const page = await getUserPage('john@foo.com', 'changeme');
  await page.goto('http://localhost:3000/schedule-builder');
  await page.waitForLoadState('networkidle');
  const preferences = new CoursePreferences(page);

  await expect(page.getByLabel('Mon', { exact: true })).toHaveCSS('accent-color', 'rgb(6, 75, 56)');

  const algorithms = await preferences.add('ICS 311');
  await expect(algorithms.getByLabel('Mon', { exact: true })).toHaveCSS('accent-color', 'rgb(6, 75, 56)');
  await expect(algorithms.getByRole('option')).toHaveText(['In-Person']);
  await expect(algorithms.getByRole('checkbox')).toHaveCount(2);
  await expect(algorithms.getByLabel('Mon', { exact: true })).toBeChecked();
  await expect(algorithms.getByLabel('Wed', { exact: true })).toBeChecked();
  await algorithms.getByLabel('Start time').fill('13:00');
  await preferences.apply();

  const database = await preferences.add('ICS 321');
  await expect(database.getByRole('option')).toHaveText(['Online']);
  await expect(database.getByRole('checkbox')).toHaveCount(0);
  await preferences.apply();

  const seminar = await preferences.add('ICS 692');
  await expect(seminar.getByRole('option')).toHaveCount(3);
  for (const format of ['Online', 'In-Person']) {
    await seminar.getByLabel('Class format').selectOption(format);
    await expect(seminar.getByRole('checkbox')).toHaveCount(1);
    await expect(seminar.getByLabel('Fri', { exact: true })).toBeChecked();
  }
  await preferences.apply();

  await page.getByRole('button', { name: /Edit ICS 311 preferences/ }).click();
  await expect(page.getByLabel('Start time', { exact: true }).last()).toHaveValue('13:00');
  await preferences.apply();
  await page.getByRole('button', { name: 'Generate Schedule' }).click();
  await expect(page.getByText('Schedules loaded')).toBeVisible();
});
test('course search combines semester availability, category, and text filters', async ({ getUserPage }) => {
  test.slow();
  const page = await getUserPage('john@foo.com', 'changeme');
  await page.goto('http://localhost:3000/schedule-builder');
  await page.waitForLoadState('networkidle');
  const term = page.getByLabel('Term', { exact: true });
  await term.selectOption('Spring 2027');
  const search = page.getByLabel('Find a course');
  const category = page.getByRole('group', { name: 'Course category' });
  await expect(category).toBeHidden();
  const list = page.getByLabel('Course suggestions');
  await search.fill('ICS311');
  await expect(category.getByRole('button')).toHaveText(['Core', 'Undergraduate', 'Graduate']);
  const algorithms = list.getByRole('button', { name: /ICS 311/ });
  for (const filter of ['Core', 'Undergraduate']) {
    await category.getByText(filter, { exact: true }).click();
    await expect(category.getByRole('button', { pressed: true })).toHaveCount(1);
    await expect(algorithms).toBeEnabled();
    const badge = algorithms.getByText(filter, { exact: true });
    const toggle = category.getByRole('button', { name: filter, exact: true });
    for (const property of ['background-color', 'border-radius', 'font-size']) {
      const expected = await badge.evaluate((el, key) => getComputedStyle(el).getPropertyValue(key), property);
      await expect(toggle).toHaveCSS(property, expected);
    }
  }
  await category.getByRole('button', { name: 'Graduate', exact: true }).click();
  await expect(algorithms).toHaveCount(0);
  await search.fill('692');
  await expect(list.getByRole('button', { name: /ICS 692/ })).toBeEnabled();
  await category.getByRole('button', { name: 'Graduate', exact: true }).click();
  await expect(category.getByRole('button', { pressed: true })).toHaveCount(0);
  await search.fill('Machine Learning Methods');
  const unavailable = list.getByRole('button', { name: /ICS 235/ });
  await expect(unavailable).toHaveCount(0);
  const termOnly = page.getByLabel('Show classes only in Spring 2027');
  await expect(termOnly).toBeChecked();
  await expect(termOnly).toHaveCSS('accent-color', 'rgb(6, 75, 56)');
  await page.getByText('Show classes only in Spring 2027', { exact: true }).click();
  await expect(termOnly).not.toBeChecked();
  await expect(unavailable).toBeDisabled();
  await search.press('Enter');
  await expect(page.getByRole('button', { name: 'Remove ICS 235' })).toHaveCount(0);

  await termOnly.check();
  await expect(unavailable).toHaveCount(0);
  await search.press('Escape');
  await expect(category).toBeHidden();
  await page.getByRole('button', { name: 'View courses unavailable in Spring 2027' }).click();
  const modal = page.getByRole('dialog', { name: 'Courses unavailable in Spring 2027' });
  await expect(modal.getByText('ICS 235', { exact: true })).toBeVisible();
  await expect(modal.getByText('ICS 369', { exact: true })).toBeAttached();
  await expect(modal.getByText('ICS 311', { exact: true })).toHaveCount(0);
  const modalSearch = modal.getByLabel('Search by course code or title');
  await modalSearch.fill('ics235');
  const rows = modal.getByRole('listitem');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Undergraduate');
  await modal.getByRole('button', { name: 'Graduate', exact: true }).click();
  await expect(modal.getByRole('status')).toContainText('No unavailable courses');
  await modal.getByRole('button', { name: 'Undergraduate', exact: true }).click();
  await modalSearch.fill('Machine Learning Methods');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('ICS 235');
  await modal.getByRole('button', { name: 'Close', exact: true }).last().click();

  const previewTerm = await term.getByRole('option').filter({ hasText: 'reference only' }).first().getAttribute('value');
  await term.selectOption(previewTerm!);
  await page.getByRole('button', { name: 'Got it' }).click();
  await search.click();
  await expect(unavailable).toBeEnabled();
  await expect(page.getByRole('button', { name: /View courses unavailable/ })).toHaveCount(0);
});
