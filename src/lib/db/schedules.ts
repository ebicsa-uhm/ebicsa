import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ICS_COURSE_TERM } from '@/lib/schedule-builder';
import { CATALOG_TERM } from '@/data/courseCatalog';

const scheduleDetails = {
  id: true,
  name: true,
  bookmarked: true,
  plannedTerm: true,
  sections: {
    orderBy: [{ course: { code: 'asc' } }, { number: 'asc' }],
    select: {
      crn: true,
      number: true,
      course: { select: { code: true, title: true, credits: true } },
      meetings: {
        orderBy: { id: 'asc' },
        select: {
          id: true,
          days: true,
          startMin: true,
          endMin: true,
          location: true,
          online: true,
          date: true,
        },
      },
    },
  },
} satisfies Prisma.SavedScheduleSelect;

const savedOrder = [
  { pos: 'asc' },
  { id: 'asc' },
] satisfies Prisma.SavedScheduleOrderByWithRelationInput[];

export type SavedSchedule = Prisma.SavedScheduleGetPayload<{
  select: typeof scheduleDetails;
}>;

export type ScheduleChange =
  | { type: 'rename'; name: string }
  | { type: 'bookmark'; bookmarked: boolean }
  | { type: 'move'; direction: 'up' | 'down' }
  | { type: 'delete' };

export class ScheduleError extends Error {}

export class DuplicateScheduleError extends ScheduleError {
  constructor(readonly scheduleId: number, readonly scheduleName: string) {
    super('You\u2019ve already saved this schedule');
  }
}

function scheduleName(value: unknown) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 80) {
    throw new ScheduleError('Enter a schedule name between 1 and 80 characters.');
  }
  return name;
}

function withOwnerLock<T>(
  email: string,
  write: (tx: Prisma.TransactionClient, userId: number) => Promise<T>,
) {
  return prisma.$transaction(async (tx) => {
    // Serialize changes to this user's schedule order across requests and app instances.
    const [owner] = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM "User" WHERE email = ${email} FOR UPDATE
    `;
    if (!owner) throw new ScheduleError('Sign in again to manage your schedules.');
    return write(tx, owner.id);
  });
}

export function listSavedSchedules(email: string) {
  return prisma.savedSchedule.findMany({
    where: { user: { email } },
    orderBy: savedOrder,
    select: scheduleDetails,
  });
}

const publishedTermKey = ICS_COURSE_TERM.toLowerCase().replace(' ', '-');

export async function suggestScheduleName(email: string, db: Prisma.TransactionClient = prisma) {
  const schedules = await db.savedSchedule.findMany({
    where: { user: { email }, plannedTerm: publishedTermKey },
    select: { name: true },
  });
  const names = new Set(schedules.map(({ name }) => name));
  const prefix = `${ICS_COURSE_TERM} Schedule `;
  let number = 1;
  while (names.has(prefix + number)) number += 1;
  return prefix + number;
}

export function createSavedSchedule(
  email: string,
  input: { name: string; term: string; crns: string[] },
) {
  const customName = input.name === '' ? null : scheduleName(input.name);
  if (input.term !== ICS_COURSE_TERM) {
    throw new ScheduleError('Choose a term with published sections before saving a schedule.');
  }


  const { crns } = input;
  if (
    !Array.isArray(crns)
    || crns.length === 0
    || crns.some((crn) => typeof crn !== 'string' || !/^\d{5}$/.test(crn))
    || new Set(crns).size !== crns.length
  ) {
    throw new ScheduleError('Generate a new schedule and try saving again.');
  }

  return withOwnerLock(email, async (tx, userId) => {
    const duplicate = await tx.savedSchedule.findFirst({
      where: {
        userId,
        plannedTerm: publishedTermKey,
        sections: { every: { crn: { in: crns } } },
        AND: crns.map((crn) => ({ sections: { some: { crn } } })),
      },
      select: { id: true, name: true },
    });
    if (duplicate) throw new DuplicateScheduleError(duplicate.id, duplicate.name);

    const sections = await tx.section.findMany({
      where: { crn: { in: crns }, term: CATALOG_TERM, active: true, closed: false },
      select: { id: true, courseId: true },
    });
    if (sections.length !== crns.length) {
      throw new ScheduleError(
        'Some sections are missing from the course database. Try generating a new schedule.',
      );
    }
    if (new Set(sections.map((section) => section.courseId)).size !== sections.length) {
      throw new ScheduleError('Choose one section per course before saving.');
    }

    await tx.savedSchedule.updateMany({
      where: { userId },
      data: { pos: { increment: 1 } },
    });

    return tx.savedSchedule.create({
      data: {
        name: customName ?? await suggestScheduleName(email, tx),
        userId,
        pos: 0,
        plannedTerm: publishedTermKey,
        sections: { connect: sections.map(({ id }) => ({ id })) },
      },
      select: { id: true, name: true },
    });
  });
}

export function updateSavedSchedule(email: string, id: number, change: ScheduleChange) {
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) {
    throw new ScheduleError('Select a saved schedule and try again.');
  }

  return withOwnerLock(email, async (tx, userId) => {
    const where = { id, userId };
    const schedule = await tx.savedSchedule.findUnique({
      where,
      select: { pos: true },
    });
    if (!schedule) {
      throw new ScheduleError('This schedule is no longer available to your account.');
    }

    switch (change?.type) {
      case 'rename':
        await tx.savedSchedule.update({
          where,
          data: { name: scheduleName(change.name) },
        });
        break;
      case 'bookmark':
        if (typeof change.bookmarked !== 'boolean') {
          throw new ScheduleError('Invalid bookmark setting.');
        }
        await tx.savedSchedule.update({
          where,
          data: { bookmarked: change.bookmarked },
        });
        break;
      case 'delete':
        await tx.savedSchedule.delete({ where });
        break;
      case 'move': {
        if (change.direction !== 'up' && change.direction !== 'down') {
          throw new ScheduleError('Choose Move up or Move down.');
        }
        const schedules = await tx.savedSchedule.findMany({
          where: { userId },
          orderBy: savedOrder,
          select: { id: true, pos: true },
        });
        const index = schedules.findIndex((item) => item.id === id);
        const neighborIndex = index + (change.direction === 'up' ? -1 : 1);
        const neighbor = schedules[neighborIndex];
        if (!neighbor) break;

        if (new Set(schedules.map((item) => item.pos)).size !== schedules.length) {
          // Reassign tied positions before applying the requested order.
          [schedules[index], schedules[neighborIndex]] = [neighbor, schedules[index]];
          for (const [position, item] of schedules.entries()) {
            if (item.pos !== position) {
              await tx.savedSchedule.update({
                where: { id: item.id, userId },
                data: { pos: position },
              });
            }
          }
        } else {
          await tx.savedSchedule.update({ where, data: { pos: neighbor.pos } });
          await tx.savedSchedule.update({
            where: { id: neighbor.id, userId },
            data: { pos: schedule.pos },
          });
        }
        break;
      }
      default:
        throw new ScheduleError('Choose a valid schedule action.');
    }
  });
}