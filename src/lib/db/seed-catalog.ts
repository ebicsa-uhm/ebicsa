import type { PrismaClient } from '@prisma/client';
import type { Catalog } from '../catalog';

/** The only term that existed before sections were term-scoped
 *  (migration 20261206212212_term_scoped_sections left those rows with
 *  term = ''). Legacy rows are adopted into this term, not the current one. */
export const LEGACY_UNSCOPED_TERM = '202730';

/**
 * Seeds/refreshes the course catalog from buildCatalog() — the same data the
 * JSON/CSV export uses, so the DB and the exports can't drift. Safe to re-run:
 * - Course rows are upserted by code and never deleted, so known courses
 *   (e.g. ICS 499 after its last section disappears) and anything students
 *   already completed survive.
 * - Legacy unscoped sections (term '') are adopted into LEGACY_UNSCOPED_TERM,
 *   or — when a scoped copy already exists — their saved-schedule links are
 *   moved onto it, so saved links survive the term-scoping migration.
 * - Sections are keyed by (crn, term); sections missing from the snapshot are
 *   retired (active = false), not deleted, so saved schedules keep them.
 * - Every snapshot section's meetings are replaced transactionally — including
 *   with zero meetings, so a section that became TBA loses its old times.
 */
export async function seedCatalog(
  prisma: PrismaClient,
  catalog: Catalog,
  log: (message: string) => void = console.log,
) {
  await adoptLegacySections(prisma, log);

  const courseIdByCode = new Map<string, number>();
  for (const course of catalog.courses) {
    const data = {
      subject: course.subject,
      number: course.number,
      title: course.title,
      credits: course.credits,
      description: course.description,
      gradeMode: course.gradeMode,
      attributes: course.attributes,
      notes: course.notes,
      status: course.status,
      prereqText: course.prereqText,
    };
    const { id } = await prisma.course.upsert({
      where: { code: course.code },
      update: data,
      create: { code: course.code, ...data },
    });
    courseIdByCode.set(course.code, id);
  }
  log(`  Upserted ${catalog.courses.length} courses`);

  const sectionIdByCrn = new Map<string, number>();
  for (const section of catalog.sections) {
    const courseId = courseIdByCode.get(section.courseCode);
    if (!courseId) continue;
    const data = {
      active: true,
      number: section.number,
      participation: section.participation,
      instructor: section.instructor,
      closed: section.closed,
      notes: section.notes,
      rating: section.rating,
      attributes: section.attributes,
      attrCodes: section.attrCodes.length ? JSON.stringify(section.attrCodes) : null,
      gradeMode: section.gradeMode,
      seatsOpen: section.seatsOpen,
      waitlistOpen: section.waitlistOpen,
      courseId,
    };
    const { id } = await prisma.section.upsert({
      where: { crn_term: { crn: section.crn, term: section.term } },
      update: data,
      create: { crn: section.crn, term: section.term, ...data },
    });
    sectionIdByCrn.set(section.crn, id);
  }
  log(`  Upserted ${catalog.sections.length} sections`);

  const meetingsByCrn = new Map<string, Catalog['meetings']>();
  for (const meeting of catalog.meetings) {
    meetingsByCrn.set(meeting.crn, [...(meetingsByCrn.get(meeting.crn) ?? []), meeting]);
  }
  let meetingCount = 0;
  for (const [crn, sectionId] of sectionIdByCrn) {
    const meetings = meetingsByCrn.get(crn) ?? [];
    await prisma.$transaction([
      prisma.meeting.deleteMany({ where: { sectionId } }),
      prisma.meeting.createMany({
        data: meetings.map((meeting) => ({
          sectionId,
          days: meeting.days,
          startMin: meeting.startMin,
          endMin: meeting.endMin,
          location: meeting.location,
          online: meeting.online,
          date: meeting.date ?? null,
        })),
      }),
    ]);
    meetingCount += meetings.length;
  }
  log(`  Replaced ${meetingCount} meetings across ${sectionIdByCrn.size} sections`);

  const retired = await prisma.section.updateMany({
    where: {
      active: true,
      NOT: { term: catalog.term, crn: { in: [...sectionIdByCrn.keys()] } },
    },
    data: { active: false },
  });
  if (retired.count > 0) log(`  Retired ${retired.count} section(s) not in the ${catalog.term} snapshot`);
}

async function adoptLegacySections(prisma: PrismaClient, log: (message: string) => void) {
  // Already-handled duplicates stay as retired, unlinked rows; skip them so a
  // repeat seed is a no-op.
  const legacy = await prisma.section.findMany({
    where: { term: '', OR: [{ active: true }, { schedules: { some: {} } }] },
    select: { id: true, crn: true, schedules: { select: { id: true } } },
  });
  for (const row of legacy) {
    const scoped = await prisma.section.findUnique({
      where: { crn_term: { crn: row.crn, term: LEGACY_UNSCOPED_TERM } },
      select: { id: true },
    });
    if (!scoped) {
      await prisma.section.update({ where: { id: row.id }, data: { term: LEGACY_UNSCOPED_TERM } });
      continue;
    }
    // Seeded once after the migration: a scoped copy exists. Move the saved
    // schedules onto it and retire the unscoped duplicate.
    await prisma.$transaction([
      prisma.section.update({
        where: { id: scoped.id },
        data: { schedules: { connect: row.schedules } },
      }),
      prisma.section.update({
        where: { id: row.id },
        data: { active: false, schedules: { set: [] } },
      }),
    ]);
  }
  if (legacy.length) log(`  Adopted ${legacy.length} legacy unscoped section(s) into ${LEGACY_UNSCOPED_TERM}`);
}
