import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { allCourses, CATALOG_TERM } from '@/data/courseCatalog';
import { confirmedPrerequisiteCodes } from '@/lib/schedule-recommendations';
import type { PrerequisiteConfirmation } from '@/lib/schedule-prerequisite-confirmations';
import { completionSource, linkCompletionSource } from '@/lib/schedule-completion';
import { currentScheduleMonth, ICS_COURSE_TERM, isPastScheduleTerm } from '@/lib/schedule-builder';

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
  | { type: 'move'; targetId: number; side: 'before' | 'after' }
  | { type: 'completeCourses' }
  | { type: 'delete'; completedCodes: string[] };

export class ScheduleError extends Error {}

export class DuplicateScheduleError extends ScheduleError {
  constructor(readonly scheduleId: number, readonly scheduleName: string, readonly inHistory: boolean) {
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

export function findSavedScheduleBySections(userId: number, crns: string[], db: Prisma.TransactionClient = prisma) {
  return db.savedSchedule.findFirst({
    where: {
      userId,
      plannedTerm: publishedTermKey,
      sections: { every: { crn: { in: crns } } },
      AND: crns.map((crn) => ({ sections: { some: { crn } } })),
    },
    select: { id: true, name: true, sections: { select: { course: { select: { code: true } } } } },
  });
}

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
  input: { name: string; term: string; crns: string[]; confirmations?: PrerequisiteConfirmation[] },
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

  const completedPrerequisites = confirmedPrerequisiteCodes(crns, input.confirmations === undefined ? [] : input.confirmations);
  if (completedPrerequisites === null) {
    throw new ScheduleError('Review your prerequisite confirmations and try saving again.');
  }

  return withOwnerLock(email, async (tx, userId) => {
    const duplicate = await findSavedScheduleBySections(userId, crns, tx);
    if (duplicate) {
      const codes = duplicate.sections.map(({ course }) => course.code);
      const completed = await tx.completedCourse.findMany({
        where: { userId, courseCode: { in: codes } }, select: { source: true },
      });
      throw new DuplicateScheduleError(
        duplicate.id, duplicate.name,
        isPastScheduleTerm(publishedTermKey, currentScheduleMonth()) || completed.some(({ source }) => completionSource(source).scheduleIds.includes(duplicate.id)),
      );
    }

    const sections = await tx.section.findMany({
      where: { crn: { in: crns }, term: CATALOG_TERM, active: true, closed: false },
      select: { id: true, courseId: true, crn: true },
    });
    if (sections.length !== crns.length) {
      // Usually the database wasn't re-seeded after a catalog refresh, or the section closed since it was listed.
      const found = new Set(sections.map(({ crn }) => crn));
      const names = crns.filter((crn) => !found.has(crn))
        .map((crn) => allCourses.find((row) => row.crn === crn)?.code ?? `CRN ${crn}`);
      throw new ScheduleError(
        `${[...new Set(names)].join(', ')} ${names.length === 1 ? 'isn’t' : 'aren’t'} in the course database for ${ICS_COURSE_TERM} (the section may have closed, or the database needs refreshing). `
        + 'Remove it or generate a new schedule, then try saving again.',
      );
    }
    if (new Set(sections.map((section) => section.courseId)).size !== sections.length) {
      throw new ScheduleError('Choose one section per course before saving.');
    }

    await tx.savedSchedule.updateMany({
      where: { userId },
      data: { pos: { increment: 1 } },
    });

    const saved = await tx.savedSchedule.create({
      data: {
        name: customName ?? await suggestScheduleName(email, tx),
        userId,
        pos: 0,
        plannedTerm: publishedTermKey,
        sections: { connect: sections.map(({ id }) => ({ id })) },
      },
      select: { id: true, name: true },
    });
    if (completedPrerequisites.length) {
      await tx.completedCourse.createMany({
        data: completedPrerequisites.map((courseCode) => ({ userId, courseCode, source: 'manual' })),
        skipDuplicates: true,
      });
    }
    return saved;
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
      case 'completeCourses': {
        const saved = await tx.savedSchedule.findUniqueOrThrow({
          where,
          select: { plannedTerm: true, sections: { select: { course: { select: { code: true } } } } },
        });
        // Keep the contributing schedule IDs in source so shared courses survive deletion.
        const source = `schedule:${id}`;
        const codes = saved.sections.map(({ course }) => course.code);
        const linked = await tx.completedCourse.findMany({
          where: { userId, courseCode: { in: codes } },
          select: { id: true, source: true },
        });
        for (const entry of linked) {
          const { origin, scheduleIds } = completionSource(entry.source);
          if (!scheduleIds.includes(id)) {
            await tx.completedCourse.updateMany({
              where: { id: entry.id, userId, source: entry.source },
              data: { source: linkCompletionSource(origin === 'schedule' && !scheduleIds.length ? 'legacy-schedule' : origin, [...scheduleIds, id]) },
            });
          }
        }
        await tx.completedCourse.createMany({
          data: saved.sections.map(({ course }) => ({
            userId, courseCode: course.code, term: saved.plannedTerm, source,
          })),
          skipDuplicates: true,
        });
        break;
      }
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
      case 'delete': {
        const linked = (await tx.completedCourse.findMany({
          where: { userId },
          select: { id: true, courseCode: true, source: true, grade: true },
        })).flatMap((entry) => {
          const { origin, scheduleIds } = completionSource(entry.source);
          return scheduleIds.includes(id) ? [{ ...entry, origin, remaining: scheduleIds.filter((value) => value !== id) }] : [];
        });
        const removable = linked.filter(({ remaining, grade, origin }) => !remaining.length && grade === null && origin === 'schedule');
        const codes = removable.map(({ courseCode }) => courseCode).sort();
        if (JSON.stringify(codes) !== JSON.stringify(change.completedCodes)) {
          throw new ScheduleError('Your completed-course checklist changed. Reopen the confirmation and review the courses before deleting.');
        }
        await tx.completedCourse.deleteMany({
          where: { userId, id: { in: removable.map((entry) => entry.id) }, source: `schedule:${id}`, grade: null },
        });
        for (const entry of linked) {
          if (!removable.includes(entry)) {
            await tx.completedCourse.updateMany({
              where: { id: entry.id, userId, source: entry.source },
              data: { source: linkCompletionSource(entry.origin === 'legacy-schedule' && !entry.remaining.length ? 'schedule' : entry.origin, entry.remaining) },
            });
          }
        }
        await tx.savedSchedule.delete({ where });
        break;
      }
      case 'move': {
        if (!Number.isInteger(change.targetId) || !['before', 'after'].includes(change.side)) {
          throw new ScheduleError('Choose a valid drop location.');
        }
        if (change.targetId === id) break;
        const schedules = await tx.savedSchedule.findMany({
          where: { userId },
          orderBy: savedOrder,
          select: { id: true, pos: true },
        });
        const index = schedules.findIndex((item) => item.id === id);
        const [moved] = schedules.splice(index, 1);
        const target = schedules.findIndex((item) => item.id === change.targetId);
        if (target < 0) throw new ScheduleError('The destination schedule is no longer available.');
        schedules.splice(target + Number(change.side === 'after'), 0, moved);
        for (const [pos, item] of schedules.entries()) {
          if (item.pos !== pos) {
            await tx.savedSchedule.update({ where: { id: item.id, userId }, data: { pos } });
          }
        }
        break;
      }
      default:
        throw new ScheduleError('Choose a valid schedule action.');
    }
  });
}
// The Profile data both builders need: degree and graduation term, plus completed courses with grades.
export async function getScheduleProfile(userId: number) {
  const [student, completed] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { major: true, expectedGrad: true } }),
    prisma.completedCourse.findMany({ where: { userId }, select: { courseCode: true, grade: true } }),
  ]);
  return { major: student?.major ?? null, expectedGrad: student?.expectedGrad ?? null, completed };
}
