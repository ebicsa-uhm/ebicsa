import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import { prisma } from '../src/lib/prisma';
import { expect, test } from './auth-utils';
import type { Page } from '@playwright/test';
// The Generator may explain skipped plan courses after generating; close that popup so the test can continue.
async function dismissSkippedNotice(page: Page) {
  const notice = page.getByRole('dialog', { name: /plan courses weren’t scheduled/ });
  await notice.getByRole('button', { name: 'Got it' }).click({ timeout: 6000 }).catch(() => undefined);
}


test('the Generator uses Profile progress, target credits, and a preferred course time window', async ({ getUserPage }) => {
  test.slow();
  const email = `generator-${randomUUID()}@example.test`;
  const password = randomUUID();
  const user = await prisma.user.create({ data: { email, password: await hash(password, 10), expectedGrad: 'Spring 2030' } });
  try {
    const page = await getUserPage(email, password);
    await page.goto('http://localhost:3000/schedule-builder');
    await page.waitForLoadState('networkidle');
    const year = page.getByLabel('Plan year');
    const coursePreferences = page.locator('summary').filter({ hasText: 'Course preferences' });
    const courseSearch = page.getByLabel('Find a suggested course');
    await expect(courseSearch).toBeHidden();
    await expect(year).toHaveValue('1');
    await year.selectOption('1');
    const firstYear = page.getByRole('region', { name: 'Year 1 sample plan' });
    await expect(firstYear).toHaveCount(0);
    const planInfo = page.getByRole('button', { name: 'View year plan' });
    await expect(planInfo).toHaveAttribute('aria-expanded', 'false');
    await planInfo.click();
    await expect(firstYear.getByRole('heading', { name: 'Fall' })).toBeVisible();
    await expect(firstYear.getByRole('heading', { name: 'Spring' })).toBeVisible();
    await expect(firstYear.getByText('ICS 111', { exact: true })).toBeVisible();
    await expect(firstYear.getByText('ICS 211', { exact: true })).toBeVisible();
    await coursePreferences.click();
    const suggestions = page.getByRole('list', { name: 'Suggested courses' });
    await expect(suggestions.getByText('ICS 111', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Recommended', exact: true, pressed: true })).toBeVisible();
    // Recommended only lists courses the Profile verifies; unverified ICS courses are on the ICS tab.
    await expect(page.getByText('Only shows classes you’re eligible to take')).toBeVisible();
    await expect(suggestions.getByText('ICS 211', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'ICS', exact: true }).click();
    const course211 = suggestions.getByRole('listitem').filter({ hasText: 'ICS 211' });
    await expect(course211.getByRole('button', { name: 'Prerequisites for ICS 211' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /^(Sat|Sun)$/ })).toHaveCount(0);
    await year.selectOption('2');
    const secondYear = page.getByRole('region', { name: 'Year 2 sample plan' });
    await expect(secondYear.getByText('ICS 241', { exact: true })).toBeVisible();
    await secondYear.getByRole('button', { name: 'Close year plan' }).click();
    await expect(secondYear).toHaveCount(0);
    await expect(suggestions.getByText('ICS 241', { exact: true })).toBeVisible();
    // Year 1 courses that aren't completed are filled in later years too, so Year 2 can still generate.
    await expect(suggestions.getByText('ICS 111', { exact: true })).toBeVisible();
    await expect(page.getByText(/No courses are ready to generate for this year/)).toHaveCount(0);
    await expect(page.getByText('Choose your preferences and press Generate Schedule to see your schedule.')).toBeVisible();
    await expect(page.getByLabel('Target credits')).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Generate Schedule' })).toBeEnabled();
    await year.selectOption('1');
    await expect(suggestions.getByText('ICS 111', { exact: true })).toBeVisible();

    const preferred = page.getByRole('list', { name: 'Preferred courses' });
    await expect(preferred).toHaveCount(0);
    await suggestions.getByRole('button', { name: 'Prefer ICS 111', exact: true }).click();
    await expect(coursePreferences).toContainText('1 preferred');
    await page.getByRole('button', { name: 'Gen Eds', exact: true }).click();
    await expect(preferred.getByRole('listitem').filter({ hasText: 'ICS 111' })).toHaveCSS('background-color', 'rgb(231, 244, 235)');
    await page.getByLabel('Designation').selectOption('FGB');
    await page.getByRole('button', { name: 'Prefer ANTH 152', exact: true }).click();
    const anthropology = preferred.getByRole('listitem').filter({ hasText: 'ANTH 152' });
    await expect(anthropology.getByText('FGB', { exact: true })).toBeVisible();
    await expect(anthropology).toHaveCSS('background-color', 'rgb(249, 239, 252)');
    await anthropology.getByRole('button', { name: 'Remove preference for ANTH 152' }).click();
    await page.getByLabel('Designation').selectOption('HSL');
    await page.getByLabel('Find a suggested course').fill('FIL');
    await expect(suggestions.getByText('FIL 101', { exact: true })).toBeVisible();
    await expect(suggestions.getByText('FIL 302', { exact: true })).toHaveCount(0);
    await page.getByLabel('Designation').selectOption('WI');
    await expect(suggestions.getByText('FIL 302', { exact: true })).toBeVisible();
    await expect(suggestions.getByText('FIL 101', { exact: true })).toHaveCount(0);
    await page.getByLabel('Find a suggested course').clear();

    await page.getByRole('button', { name: 'Requirements', exact: true }).click();
    await expect(suggestions.getByText('MATH 140X', { exact: true })).toBeVisible();
    await year.selectOption('3');
    await expect(page.getByRole('button', { name: 'Requirements', pressed: true })).toBeVisible();
    const math = suggestions.getByRole('listitem').filter({ hasText: 'MATH 307' });
    await expect(math.getByText('Recommended for Year 3')).toBeVisible();
    const chemistry = suggestions.getByRole('listitem').filter({ hasText: /CHEM 161 ·/ });
    await expect(chemistry).toBeVisible();
    await expect(chemistry.getByText('Recommended for Year 3')).toHaveCount(0);
    await chemistry.getByRole('button', { name: 'Prerequisites for CHEM 161' }).click();
    const chemistryReview = page.getByRole('dialog', { name: 'CHEM 161 prerequisites' });
    await expect(chemistryReview.getByText(/successful completion of placement exam/)).toBeVisible();
    await chemistryReview.getByRole('button', { name: 'Close', exact: true }).last().click();

    await prisma.completedCourse.createMany({
      data: ['ICS 111', 'MATH 307'].map((courseCode) => ({
        userId: user.id, courseCode, grade: 'B', term: 'fall-2026', source: 'transcript',
      })),
    });
    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(year).toHaveValue('1');
    await year.selectOption('1');
    await coursePreferences.click();
    await expect(suggestions.getByText('ICS 111', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Requirements', exact: true }).click();
    await courseSearch.fill('MATH 307');
    const completedMath = suggestions.getByRole('listitem').filter({ hasText: 'MATH 307' });
    await expect(completedMath.getByText('Already completed')).toBeVisible();
    await expect(completedMath.locator('[data-completed="true"]')).toHaveCSS('background-color', 'rgb(240, 241, 242)');

    await page.getByRole('button', { name: 'ICS', exact: true }).click();
    await courseSearch.fill('ICS 111');
    await expect(suggestions.getByText('Already completed')).toBeVisible();
    const retake = suggestions.getByRole('button', { name: 'Retake ICS 111' });
    const retakeDialog = page.getByRole('dialog', { name: 'Retake ICS 111?' });
    await retake.click();
    await retakeDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Preferred courses' })).toHaveCount(0);
    await retake.click();
    await retakeDialog.getByRole('button', { name: 'Prefer retake' }).click();
    const preferences = page.getByRole('list', { name: 'Preferred courses' });
    await expect(preferences.getByText('ICS 111', { exact: true })).toBeVisible();
    await page.getByLabel('Target credits').fill('4');
    await page.getByRole('button', { name: 'Generate Schedule' }).click();
    await dismissSkippedNotice(page);
    await page.getByRole('region', { name: 'Schedule preview' }).getByRole('button', { name: /^ICS 111 / }).click();
    await expect(page.getByRole('dialog', { name: 'ICS 111 section details' }).getByText(/^ICS 111 · Section/)).toBeVisible();
    // The details panel opens over the preferences list; close it so the next clicks aren't covered.
    await page.getByRole('dialog', { name: 'ICS 111 section details' }).getByRole('button', { name: 'Close section details' }).click();
    await preferences.getByRole('button', { name: 'Remove preference for ICS 111' }).click();

    await page.getByRole('button', { name: 'Recommended', exact: true }).click();
    await courseSearch.fill('ICS211');
    await page.getByRole('button', { name: 'Prefer ICS 211', exact: true }).click();
    await page.getByRole('button', { name: 'Edit ICS 211 preferences' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit ICS 211 preferences' });
    await dialog.getByLabel('Start time').fill('14:00');
    await dialog.getByRole('button', { name: 'Apply preferences' }).click();
    await page.getByLabel('Target credits').fill('4');
    await page.getByRole('button', { name: 'Generate Schedule' }).click();
    const generation = page.getByRole('dialog', { name: 'Generating schedule' });
    await expect(generation.getByRole('progressbar', { name: 'Schedule generation progress' })).toBeVisible();
    await expect(generation.getByText('Generating schedule…', { exact: true })).toBeVisible();
    await expect(generation.getByRole('status')).toHaveCount(0);
    await expect(generation.getByRole('status')).toHaveText('No schedules generated');
    const failure = page.getByRole('dialog', { name: 'No schedule generated' });
    await expect(failure.getByText(/ICS 211 had no sections that matched/)).toBeVisible();
    await expect(generation).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(failure).toBeVisible();
    await failure.getByRole('button', { name: 'Close' }).click();
    await expect(failure).toHaveCount(0);

    await page.getByRole('button', { name: 'Edit ICS 211 preferences' }).click();
    await dialog.getByRole('button', { name: 'Use default' }).click();
    await page.getByRole('button', { name: 'Generate Schedule' }).click();
    await expect(generation.getByRole('status')).toContainText('Success!');
    await expect(page.getByRole('heading', { name: 'Selected sections' })).toHaveCount(0);
    await expect(generation.getByRole('status')).toContainText('1 class in the first schedule');
    await expect(generation.getByText('Generating schedule…', { exact: true })).toHaveCount(0);
    await expect(generation.getByRole('status')).toContainText(/schedule options? generated/);
    await expect(generation.getByRole('progressbar')).toHaveCount(0);
    await dismissSkippedNotice(page);
    await expect(generation).toHaveCount(0);
    await expect(page.getByText('4 of 4 target credits')).toBeVisible();
    const preview = page.getByRole('region', { name: 'Schedule preview' });
    await preview.getByRole('button', { name: /^ICS 211 / }).click();
    const details = preview.getByRole('dialog', { name: 'ICS 211 section details' });
    const openSectionDetails = async (code: string) => {
      const panel = preview.getByRole('dialog', { name: `${code} section details` });
      if (!(await panel.isVisible())) await preview.getByRole('button', { name: new RegExp(`^${code} `) }).click();
      return panel;
    };
    const generatedSection = await details.getByText(/^ICS 211 · Section/).innerText();
    const generatedCrn = await details.locator('dd').first().innerText();
    const manualBuilder = page.getByRole('button', { name: 'Manual Builder', exact: true });
    const editInManual = page.getByRole('button', { name: 'Edit in Manual Builder', exact: true });
    const manualHelp = page.getByRole('tooltip');
    await expect(manualBuilder).toHaveCount(0);
    await editInManual.locator('svg').hover();
    await expect(manualHelp).toHaveText(/Open this schedule with its sections selected/);
    await expect(manualHelp).toHaveCSS('background-color', 'rgb(33, 37, 41)');
    await editInManual.getByText('Edit in Manual Builder').hover();
    await expect(manualHelp).toBeHidden();
    await editInManual.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(editInManual).toBeFocused();
    await expect(manualHelp).toBeVisible();
    await editInManual.click();
    await expect(page).toHaveURL(/\/schedule-builder\/manual\?/);
    expect(new URL(page.url()).searchParams.getAll('crn')).toEqual([generatedCrn]);
    await expect((await openSectionDetails('ICS 211')).getByText(generatedSection, { exact: true })).toBeVisible();
    await page.getByLabel('Find a course').fill('ICS 211');
    const manualCourse = page.getByRole('list', { name: 'ICS search results' }).getByRole('listitem')
      .filter({ has: page.getByText('ICS 211', { exact: true }) });
    const courseDrawer = page.getByRole('complementary', { name: 'ICS 211 sections' });
    await manualCourse.getByRole('button', { name: 'Prerequisites for ICS 211', exact: true }).click();
    const manualPrerequisites = page.getByRole('dialog', { name: 'ICS 211 prerequisites' });
    await expect(manualPrerequisites.getByText('ICS 111 (C or better)')).toBeVisible();
    await expect(courseDrawer).toHaveCount(0);
    await manualPrerequisites.getByRole('button', { name: 'Close', exact: true }).last().click();
    await expect(manualPrerequisites).toHaveCount(0);
    const manualCard = manualCourse.locator('[data-group="ICS"]');
    const cardBounds = await manualCard.boundingBox();
    if (!cardBounds) throw new Error('The Manual Builder course card was not visible.');
    await manualCard.click({ position: { x: cardBounds.width - 15, y: cardBounds.height / 2 } });
    await expect(courseDrawer.getByRole('button', { name: 'Current section' })).toBeDisabled();
    await courseDrawer.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Change ICS 211' }).click();
    const change = page.getByRole('dialog', { name: 'Change ICS 211 section' });
    await expect(change.getByRole('button', { name: 'Current section' })).toBeDisabled();
    await expect(change.getByText(new RegExp(`^${generatedCrn} ·`))).toBeVisible();
    await change.getByRole('button', { name: 'Swap section' }).first().click();
    const swappedDetails = await openSectionDetails('ICS 211');
    await expect(swappedDetails.getByText(generatedSection, { exact: true })).toHaveCount(0);
    await expect(swappedDetails.getByText(/^ICS 211 · Section/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save Schedule' })).toBeEnabled();
    const swappedSection = await swappedDetails.getByText(/^ICS 211 · Section/).innerText();

    await page.getByRole('button', { name: 'Back to Generator' }).click();
    await expect(page).toHaveURL(/\/schedule-builder\?/);
    await expect(page.locator('summary').filter({ hasText: '1 preferred' })).toBeVisible();
    await preview.getByRole('button', { name: /^ICS 211 / }).click();
    await expect(details.getByText(swappedSection, { exact: true })).toBeVisible();
    const swappedCrn = await details.locator('dd').first().innerText();
    expect(swappedCrn).not.toBe(generatedCrn);

    await expect(editInManual).toBeVisible();
    await expect(manualBuilder).toHaveCount(0);
    await editInManual.click();
    await expect(page).toHaveURL(/\/schedule-builder\/manual\?/);
    expect(new URL(page.url()).searchParams.getAll('crn')).toEqual([swappedCrn]);
    await expect((await openSectionDetails('ICS 211')).getByText(swappedSection, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Remove ICS 211' }).click();
    await page.getByRole('button', { name: 'Back to Generator' }).click();
    await expect(page).toHaveURL(/\/schedule-builder\?/);
    await expect(preview.getByRole('heading', { name: 'Selected sections' })).toHaveCount(0);
    await expect(editInManual).toHaveCount(0);
    await expect(manualBuilder).toBeEnabled();
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test('a BA ICS junior can generate from checked courses without a transcript', async ({ getUserPage }) => {
  const email = `junior-${randomUUID()}@example.test`;
  const password = randomUUID();
  const user = await prisma.user.create({
    data: { email, password: await hash(password, 10), major: 'ba-ics', expectedGrad: 'Spring 2028' },
  });
  try {
    await prisma.completedCourse.createMany({
      data: ['ICS 212', 'ICS 311', 'ICS 314'].map((courseCode) => ({ userId: user.id, courseCode, source: 'manual' })),
    });
    const page = await getUserPage(email, password);
    await page.goto('http://localhost:3000/schedule-builder');
    await page.waitForLoadState('networkidle');
    await expect(page.getByLabel('Plan year')).toHaveValue('3');
    const checkCompletedPlan = async () => {
      const year = page.getByLabel('Plan year');
      // A choice made before the page finishes hydrating is reset, so retry until it sticks.
      await expect(async () => {
        await year.selectOption('2');
        await expect(year).toHaveValue('2', { timeout: 1000 });
      }).toPass();
      await page.getByRole('button', { name: 'View year plan' }).click();
      const plan = page.getByRole('region', { name: 'Year 2 sample plan' });
      await expect(plan.getByTitle('Completed in My Profile')).toHaveText(['ICS 212 (completed)', 'ICS 311 (completed)', 'ICS 314 (completed)']);
      await expect(plan.getByText(/ECE 367/)).toBeVisible();
      await plan.getByRole('button', { name: 'Close year plan' }).click();
      await year.selectOption('3');
    };
    await checkCompletedPlan();
    const header = page.locator('main > header');
    await expect(header.getByRole('heading', { name: 'Schedule Builder' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'How the Generator picks classes' })).toBeVisible();
    await expect(page.getByLabel('Find a suggested course')).toBeHidden();
    await page.getByLabel('Target credits').fill('3');
    await page.getByRole('button', { name: 'Generate Schedule' }).click();
    await dismissSkippedNotice(page);
    const preview = page.getByRole('region', { name: 'Schedule preview' });
    await expect(preview.getByText('3 of 3 target credits')).toBeVisible();
    const planYear = page.getByLabel('Plan year');
    const generate = page.getByRole('button', { name: 'Generate Schedule' });
    const generationControl = page.getByRole('group', { name: 'Schedule generation' });
    const yearTooltip = generationControl.getByRole('tooltip');
    for (const year of ['1', '2']) {
      await planYear.selectOption(year);
      await page.getByRole('button', { name: 'View year plan' }).click();
      await expect(page.getByRole('region', { name: `Year ${year} sample plan` })).toBeVisible();
      await page.getByRole('button', { name: 'Close year plan' }).click();
      await expect(generate).toBeVisible();
      await expect(generate).toBeDisabled();
      await expect(preview.getByRole('heading', { name: 'Weekly calendar' })).toBeVisible();
      await expect(preview.getByText('3 of 3 target credits')).toBeVisible();
      await generationControl.hover();
      await expect(yearTooltip).toContainText('Select Year 3 or later to generate a schedule.');
    }
    await generationControl.focus();
    await page.getByRole('heading', { name: 'Schedule Builder' }).hover();
    await expect(yearTooltip).toBeVisible();
    await planYear.selectOption('4');
    await expect(generationControl).toHaveCount(0);
    await planYear.selectOption('3');
    await expect(page.getByLabel('Target credits')).toHaveValue('3');
    await expect(page.getByRole('button', { name: 'Generate Schedule' })).toBeEnabled();
    await expect(preview.getByRole('button', { name: 'Edit in Manual Builder', exact: true })).toBeEnabled();
    await page.locator('summary').filter({ hasText: 'Course preferences' }).click();
    const suggestions = page.getByRole('list', { name: 'Suggested courses' });
    const course312 = suggestions.getByRole('listitem').filter({ has: page.getByText('ICS 312', { exact: true }) });
    await expect(course312.getByText(/Degree option · Uses Profile checklist · 1 open section/)).toBeVisible();
    await expect(suggestions.getByRole('button', { name: 'Prefer ICS 313', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'ICS', exact: true }).click();
    await course312.getByRole('button', { name: 'Prefer ICS 312', exact: true }).click();
    await page.getByRole('button', { name: 'Generate Schedule' }).click();
    await dismissSkippedNotice(page);
    await expect(preview.getByRole('button', { name: /^ICS 312 / })).toBeVisible();
    await preview.getByRole('button', { name: 'Edit in Manual Builder', exact: true }).click();
    await expect(page.getByRole('button', { name: 'About Manual Builder' })).toBeVisible();
    await checkCompletedPlan();
    await preview.getByRole('button', { name: /^ICS 312 / }).click();
    await expect(preview.getByRole('dialog', { name: 'ICS 312 section details' }).getByText(/^ICS 312 · Section/)).toBeVisible();
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test('confirmed prerequisites survive both builders and are recorded only after saving', async ({ getUserPage }) => {
  test.slow();
  const email = `prerequisite-${randomUUID()}@example.test`;
  const password = randomUUID();
  const user = await prisma.user.create({ data: { email, password: await hash(password, 10) } });
  try {
    const page = await getUserPage(email, password);
    await page.goto('http://localhost:3000/schedule-builder');
    await page.waitForLoadState('networkidle');
    const year = page.getByLabel('Plan year');
    await page.locator('summary').filter({ hasText: 'Course preferences' }).click();
    await page.getByRole('button', { name: 'ICS', exact: true }).click();
    const search = page.getByLabel('Find a suggested course');
    await search.fill('ICS 414');
    await expect(page.getByText('No matching courses.')).toBeVisible();
    await year.selectOption('4');
    await search.fill('ICS 414');
    await expect(page.getByRole('list', { name: 'Suggested courses' }).getByText('ICS 414', { exact: true })).toBeVisible();
    await year.selectOption('1');
    await search.fill('ICS 211');
    await page.getByRole('button', { name: 'Prefer ICS 211', exact: true }).click();
    const warning = page.getByRole('dialog', { name: 'ICS 211 prerequisites' });
    await expect(warning.getByText('ICS 111 (C or better)')).toBeVisible();
    await expect(warning.getByRole('link', { name: 'My Profile' })).toHaveAttribute('href', '/profile');
    await warning.getByRole('button', { name: 'Add with warning' }).click();
    const override = page.getByRole('dialog', { name: 'Add ICS 211 without confirmed prerequisites?' });
    await expect(override).toBeVisible();
    await override.getByRole('button', { name: 'Add anyway' }).click();
    await expect(override).toBeHidden();
    await page.getByRole('list', { name: 'Preferred courses' }).getByRole('button', { name: 'Remove preference for ICS 211' }).click();

    await page.getByRole('button', { name: 'Prefer ICS 211', exact: true }).click();
    const [profilePage] = await Promise.all([
      page.waitForEvent('popup'),
      warning.getByRole('link', { name: 'My Profile' }).click(),
    ]);
    await profilePage.waitForLoadState('networkidle');
    await profilePage.getByRole('button', { name: '100-Level' }).click(); // completed courses sit in a collapsed accordion
    const profilePrerequisite = profilePage.getByRole('checkbox', { name: /^ICS 111 ·/ });
    await profilePrerequisite.check();
    await expect.poll(() => prisma.completedCourse.count({ where: { userId: user.id, courseCode: 'ICS 111' } })).toBe(1);
    await page.bringToFront();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(warning.getByRole('button', { name: 'Add', exact: true })).toBeVisible();

    await profilePage.bringToFront();
    await profilePrerequisite.uncheck();
    await expect.poll(() => prisma.completedCourse.count({ where: { userId: user.id, courseCode: 'ICS 111' } })).toBe(0);
    await profilePage.close();
    await page.bringToFront();
    await warning.getByRole('button', { name: 'Refresh completed courses' }).click();
    await warning.getByRole('button', { name: 'Add with warning' }).click();
    await override.getByRole('button', { name: 'Review prerequisites' }).click();
    await warning.getByRole('checkbox', { name: /ICS 111/ }).check();
    await warning.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(warning).toBeHidden();
    await expect(override).toBeHidden();
    await expect(prisma.completedCourse.count({ where: { userId: user.id } })).resolves.toBe(0);

    await page.getByLabel('Target credits').fill('4');
    await page.getByRole('button', { name: 'Generate Schedule' }).click();
    await dismissSkippedNotice(page);
    await expect(page.getByText('4 of 4 target credits')).toBeVisible();
    await page.getByRole('button', { name: 'Edit in Manual Builder', exact: true }).click();
    await expect(page).toHaveURL(/\/schedule-builder\/manual\?/);
    await page.getByRole('button', { name: 'Change ICS 211' }).click();
    await page.getByRole('dialog', { name: 'Change ICS 211 section' }).getByRole('button', { name: 'Swap section' }).first().click();
    await expect(prisma.completedCourse.count({ where: { userId: user.id } })).resolves.toBe(0);
    await page.getByRole('button', { name: 'Back to Generator' }).click();
    await expect(page).toHaveURL(/\/schedule-builder\?/);
    await expect(page.getByText('From Manual Builder', { exact: true })).toBeVisible();
    await expect(page.getByText('4 credits', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Save Schedule' }).click();
    await page.getByRole('button', { name: 'Confirm Save' }).click();
    await expect(page.getByText('Saved successfully!')).toBeVisible();
    expect(await prisma.completedCourse.findMany({ where: { userId: user.id }, select: { courseCode: true, grade: true, source: true } }))
      .toEqual([{ courseCode: 'ICS 111', grade: null, source: 'manual' }]);
  } finally {
    await prisma.savedSchedule.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});
