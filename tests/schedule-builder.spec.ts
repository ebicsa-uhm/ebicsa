import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import type { Page } from '@playwright/test';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';

class ScheduleBuilder {
  constructor(readonly page: Page) {}

  async generate(code: string, credits: number) {
    await this.page.goto('http://localhost:3000/schedule-builder');
    await this.page.waitForLoadState('networkidle');
    await this.page.locator('summary').filter({ hasText: 'Course preferences' }).click();
    await this.page.getByRole('button', { name: `Prefer ${code}`, exact: true }).click();
    await this.page.getByLabel('Target credits').fill(String(credits));
    await this.page.getByRole('button', { name: 'Generate Schedule' }).click();
    const generation = this.page.getByRole('dialog', { name: 'Generating schedule' });
    await expect(generation).toBeVisible();
    await expect(generation).toHaveCount(0);
    // The Generator may explain skipped plan courses after generating; close it so the test can continue.
    await this.page.getByRole('dialog', { name: /plan courses weren’t scheduled/ }).getByRole('button', { name: 'Got it' }).click({ timeout: 6000 }).catch(() => undefined);
    await expect(this.page.getByText(`${credits} of ${credits} target credits`)).toBeVisible();
  }

  async openSave(number: number) {
    await this.page.getByRole('button', { name: 'Save Schedule' }).click();
    await expect(this.page.getByLabel('Schedule name (optional)')).toHaveAttribute(
      'placeholder', `Spring 2027 Schedule ${number}`,
    );
  }

  confirm() {
    return this.page.getByRole('button', { name: 'Confirm Save' }).click();
  }
}

test('numbered defaults, duplicate sections, and custom names survive a reload', async ({ getUserPage }) => {
  test.slow();
  // Each browser gets a fresh account so numbering starts at 1 on every run.
  const email = `builder-${randomUUID()}@example.test`;
  const password = randomUUID();
  const user = await prisma.user.create({ data: { email, password: await hash(password, 10) } });
  try {
    await prisma.completedCourse.create({ data: { userId: user.id, courseCode: 'MATH 241', grade: 'A', source: 'manual' } });
    const page = await getUserPage(email, password);
    const builder = new ScheduleBuilder(page);
    await builder.generate('ICS 111', 4);
    // Staying on the page after a navigation warning opens the inline name field.
    await page.getByRole('main').getByRole('link', { name: 'Home', exact: true }).click();
    await page.getByRole('dialog', { name: 'Leave without saving?' }).getByRole('button', { name: 'Stay and save' }).click();
    await expect(page.getByLabel('Schedule name (optional)')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await builder.openSave(1);
    await builder.confirm();
    await expect(page.getByRole('status').getByText('Saved successfully!')).toBeVisible();
    await builder.openSave(2);
    await page.getByLabel('Schedule name (optional)').fill('Same sections');
    await builder.confirm();
    const duplicate = page.getByRole('region', { name: 'Save schedule' });
    await expect(duplicate.getByRole('alert')).toContainText('Saved as “Spring 2027 Schedule 1” in My Schedules.');
    await duplicate.getByRole('link', { name: 'Spring 2027 Schedule 1' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Spring 2027 Schedule 1' })).toBeVisible();
    await expect(prisma.savedSchedule.count({ where: { userId: user.id } })).resolves.toBe(1);

    await builder.generate('ICS 141', 3);
    await builder.openSave(2);
    await page.getByLabel('Schedule name (optional)').fill('MWF classes');
    await builder.confirm();
    await page.getByRole('link', { name: 'MWF classes' }).click();
    await expect(page).toHaveURL(/\/my-schedules\?schedule=\d+/);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'MWF classes', level: 2 })).toBeVisible();
    const currentSchedule = await prisma.savedSchedule.findFirstOrThrow({
      where: { userId: user.id, name: 'MWF classes' }, select: { sections: { select: { crn: true } } },
    });
    await page.getByRole('link', { name: 'Edit in Manual Builder' }).click();
    await expect(page).toHaveURL(/\/schedule-builder\/manual\?/);
    expect(new URL(page.url()).searchParams.getAll('crn')).toEqual(currentSchedule.sections.map(({ crn }) => crn));
    await expect(page.getByText('Save your changes as a new schedule when you’re ready.')).toBeVisible();

    // A blank retry suggests number 2, but the duplicate message must use the stored custom name.
    await builder.generate('ICS 141', 3);
    await builder.openSave(2);
    await builder.confirm();
    await expect(duplicate.getByRole('alert')).toContainText('Saved as “MWF classes” in My Schedules.');

    // Seed a prior-term schedule for this account. Its existing graded course must survive completion.
    const sections = await prisma.section.findMany({
      where: { course: { code: { in: ['ICS 111', 'ICS 141'] } } },
      distinct: ['courseId'], select: { id: true },
    });
    expect(sections).toHaveLength(2);
    const past = await prisma.savedSchedule.create({
      data: { name: 'Past semester', plannedTerm: 'fall-2020', userId: user.id, pos: 2, sections: { connect: sections } },
    });
    await prisma.completedCourse.create({ data: { userId: user.id, courseCode: 'ICS 111', grade: 'A', term: 'fall-2020', source: 'transcript' } });
    await duplicate.getByRole('link', { name: 'MWF classes' }).click();
    await page.getByLabel('Past schedules only').check();
    await page.getByRole('button', { name: /^Past semester\b/ }).click();
    await expect(page.getByRole('heading', { name: 'Past semester' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^MWF classes\b/ })).toHaveCount(0);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await page.getByLabel('Actions for Past semester').click();
      await page.getByRole('button', { name: 'Mark courses complete' }).click();
      const confirmation = page.getByRole('dialog', { name: 'Mark courses complete?' });
      await expect(confirmation).toContainText('Past semester');
      await confirmation.getByRole('button', { name: 'Mark courses complete' }).click();
      const success = page.getByRole('dialog', { name: 'Courses marked complete' });
      await expect(success.getByRole('status')).toContainText('Past semester');
      if (attempt === 0) {
        await success.getByRole('button', { name: 'Not now' }).click();
      } else {
        // The second pass changes a grade; ICS 111 starts at its saved grade and ICS 141 stays ungraded.
        await success.getByRole('button', { name: 'Enter grades' }).click();
        await expect(success.getByLabel('ICS 111')).toHaveValue('A');
        await expect(success.getByLabel('ICS 141')).toHaveValue('');
        await success.getByLabel('ICS 111').selectOption('A-');
        await success.getByRole('button', { name: 'Save grades' }).click();
        await expect(success).toBeHidden();
      }
    }
    // Completing one schedule must not archive a different save that shares its courses.
    await expect(page.getByRole('button', { name: /^MWF classes\b/ })).toHaveCount(0);
    await page.getByLabel('Past schedules only').uncheck();
    await expect(page.getByRole('button', { name: /^MWF classes\b/ })).toBeVisible();
    // Firefox aborts a goto that lands while the page is still navigating, so retry it.
    await expect(async () => { await page.goto('http://localhost:3000/profile'); }).toPass();
    await page.getByRole('button', { name: '100-Level' }).click(); // completed courses sit in a collapsed accordion
    await expect(page.getByRole('checkbox', { name: /^ICS 111 ·/ })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /^ICS 141 ·/ })).toBeChecked();

    expect(await prisma.completedCourse.findMany({
      where: { userId: user.id }, orderBy: { courseCode: 'asc' },
      select: { courseCode: true, grade: true, term: true, source: true },
    })).toEqual([
      { courseCode: 'ICS 111', grade: 'A-', term: 'fall-2020', source: `transcript|schedules=${past.id}` },
      { courseCode: 'ICS 141', grade: null, term: 'fall-2020', source: `schedule:${past.id}` },
      { courseCode: 'MATH 241', grade: 'A', term: null, source: 'manual' },
    ]);

    await page.goto('http://localhost:3000/schedule-builder');
    await page.locator('summary').filter({ hasText: 'Course preferences' }).click();
    await expect(page.getByRole('button', { name: 'Prefer ICS 141', exact: true })).toHaveCount(0);
    await page.goto('http://localhost:3000/my-schedules');
    await expect(page.getByRole('heading', { name: 'Saved schedules' })).toBeVisible();
    await page.getByLabel('Past schedules only').check();

    await page.getByLabel('Actions for Past semester').click();
    await page.getByRole('button', { name: 'Delete schedule' }).click();
    const deletion = page.getByRole('dialog', { name: 'Delete this schedule?' });
    await expect(deletion.getByText('ICS 141', { exact: true })).toBeVisible();
    await expect(deletion.getByText('ICS 111', { exact: true })).toHaveCount(0);
    await deletion.getByRole('button', { name: 'Delete schedule' }).click();
    await expect(page.getByText('was removed from My Schedules.')).toBeVisible();

    await page.goto('http://localhost:3000/profile');
    await page.getByRole('button', { name: '100-Level' }).click(); // completed courses sit in a collapsed accordion
    await expect(page.getByRole('checkbox', { name: /^ICS 141 ·/ })).not.toBeChecked();
    await expect(page.getByRole('checkbox', { name: /^ICS 111 ·/ })).toBeChecked();
    await expect(prisma.completedCourse.findUnique({
      where: { userId_courseCode: { userId: user.id, courseCode: 'ICS 111' } },
      select: { grade: true, term: true, source: true },
    })).resolves.toEqual({ grade: 'A-', term: 'fall-2020', source: 'transcript' });

    await page.goto('http://localhost:3000/my-schedules');
    await page.getByRole('button', { name: /^MWF classes\b/ }).click();
    await page.getByLabel('Actions for MWF classes').click();
    await page.getByRole('button', { name: 'Mark courses complete' }).click();
    await page.getByRole('dialog', { name: 'Mark courses complete?' })
      .getByRole('button', { name: 'Mark courses complete' }).click();
    await page.getByRole('dialog', { name: 'Courses marked complete' }).getByRole('button', { name: 'Not now' }).click();
    await expect(page.getByLabel('Past schedules only')).not.toBeChecked();
    await expect(page.getByRole('heading', { name: 'Spring 2027 Schedule 1' })).toBeVisible();
  } finally {
    await prisma.savedSchedule.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});
