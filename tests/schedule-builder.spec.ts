import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import type { Page } from '@playwright/test';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';

class ScheduleBuilder {
  constructor(readonly page: Page) {}

  async generate(codes: string[]) {
    await this.page.goto('http://localhost:3000/schedule-builder');
    // Wait for the Builder to hydrate before interacting with its search form.
    await this.page.waitForLoadState('networkidle');
    for (const code of codes) {
      await this.page.getByLabel('Find a course').fill(code);
      await this.page.getByLabel('Course suggestions').getByRole('button', { name: new RegExp(code) }).click();
      await this.page.getByRole('button', { name: 'No, keep default' }).click();
    }
    await this.page.getByRole('button', { name: 'Generate Schedule' }).click();
    await this.page.getByRole('button', { name: 'View schedules' }).click();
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
    const page = await getUserPage(email, password);
    const builder = new ScheduleBuilder(page);
    await builder.generate(['ICS 311']);
    await builder.openSave(1);
    await builder.confirm();
    await expect(page.getByRole('status').getByText('Saved successfully!')).toBeVisible();
    await page.getByRole('button', { name: 'Back to builder' }).click();
    await builder.openSave(2);
    await page.getByLabel('Schedule name (optional)').fill('Same sections');
    await builder.confirm();
    const duplicate = page.getByRole('dialog', { name: 'You\u2019ve already saved this schedule' });
    await expect(duplicate.getByRole('alert')).toContainText('Saved as “Spring 2027 Schedule 1” in My Schedules.');
    await duplicate.getByRole('link', { name: 'Open My Schedules' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Spring 2027 Schedule 1' })).toBeVisible();
    await expect(prisma.savedSchedule.count({ where: { userId: user.id } })).resolves.toBe(1);

    await builder.generate(['ICS 314']);
    await builder.openSave(2);
    await page.getByLabel('Schedule name (optional)').fill('MWF classes');
    await builder.confirm();
    await page.getByRole('link', { name: 'Open My Schedules' }).click();
    await expect(page).toHaveURL(/\/my-schedules\?schedule=\d+/);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'MWF classes', level: 2 })).toBeVisible();

    // A blank retry suggests number 2, but the duplicate message must use the stored custom name.
    await builder.generate(['ICS 314']);
    await builder.openSave(2);
    await builder.confirm();
    await expect(duplicate.getByRole('alert')).toContainText('Saved as “MWF classes” in My Schedules.');
  } finally {
    await prisma.savedSchedule.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
});
