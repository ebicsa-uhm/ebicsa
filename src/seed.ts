import { prisma } from './lib/prisma';
import { Role } from '@prisma/client';
import { hash } from 'bcrypt';
import * as config from '../config/settings.development.json';
import { buildCatalog } from './lib/catalog';
import { CATALOG_TERM } from './data/courseCatalog';

/**
 * Seeds/refreshes the course catalog for CATALOG_TERM (the term baked into
 * the generated data files). Safe to re-run:
 * - Course rows are upserted by code and never deleted, so courses with zero
 *   sections this term (and anything students already completed) survive.
 * - Sections are keyed by (crn, term): CRNs from other terms can't collide.
 * - Sections missing from the snapshot are retired (active = false) rather
 *   than deleted, so SavedSchedule references stay intact while current-term
 *   searches ignore them.
 * - Meetings are replaced inside a transaction so a failed insert can't
 *   leave a section without meeting times.
 *
 * All catalog interpretation lives in buildCatalog() (src/lib/catalog.ts) —
 * the same function the JSON/CSV export uses — so the DB and the checked-in
 * exports can never drift apart.
 */
async function seedCourses() {
  const catalog = buildCatalog();

  // Pass 1: courses (including pathway stubs with zero sections — they still
  // need a Course row so completed-course checklists and lookups resolve).
  const courseIdByCode = new Map<string, number>();
  for (const course of catalog.courses) {
    const { id } = await prisma.course.upsert({
      where: { code: course.code },
      update: {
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
      },
      create: {
        code: course.code,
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
      },
    });
    courseIdByCode.set(course.code, id);
  }
  console.log(`  Upserted ${catalog.courses.length} courses`);

  // Pass 2: sections, keyed by (crn, term).
  const sectionIdByCrn = new Map<string, number>();
  const seenCrns = new Set<string>();
  for (const section of catalog.sections) {
    seenCrns.add(section.crn);
    const courseId = courseIdByCode.get(section.courseCode);
    if (!courseId) continue;
    const { id } = await prisma.section.upsert({
      where: { crn_term: { crn: section.crn, term: section.term } },
      update: {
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
        courseId,
      },
      create: {
        crn: section.crn,
        term: section.term,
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
        courseId,
      },
    });
    sectionIdByCrn.set(section.crn, id);
  }
  console.log(`  Upserted ${catalog.sections.length} sections`);

  // Pass 3: meetings, replaced transactionally per section.
  const meetingsByCrn = new Map<string, typeof catalog.meetings>();
  for (const meeting of catalog.meetings) {
    meetingsByCrn.set(meeting.crn, [...(meetingsByCrn.get(meeting.crn) ?? []), meeting]);
  }
  let meetingCount = 0;
  for (const [crn, meetings] of meetingsByCrn) {
    const sectionId = sectionIdByCrn.get(crn);
    if (!sectionId) continue;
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
  console.log(`  Replaced ${meetingCount} meetings across ${meetingsByCrn.size} sections`);

  // Retire sections missing from the snapshot — both stale CRNs of the
  // catalog term and rows from other/legacy terms. Rows stay in the DB so
  // saved schedules keep their references; queries filter on active + term.
  const retired = await prisma.section.updateMany({
    where: {
      active: true,
      NOT: { term: CATALOG_TERM, crn: { in: [...seenCrns] } },
    },
    data: { active: false },
  });
  if (retired.count > 0) {
    console.log(`  Retired ${retired.count} section(s) not in the ${CATALOG_TERM} snapshot`);
  }
}

async function main() {
  console.log(`Seeding the database (term ${CATALOG_TERM})`);
  const password = await hash('changeme', 10);
  for (const account of config.defaultAccounts) {
    const role = account.role as Role || Role.USER;
    console.log(`  Creating user: ${account.email} with role: ${role}`);
    await prisma.user.upsert({
      where: { email: account.email },
      update: {},
      create: {
        email: account.email,
        password,
        role,
      },
    });
  }
  await seedCourses();
}
main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
