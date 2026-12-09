import {
  DEGREE_PATHWAYS,
  courseNumber,
  courseParticipation,
  courseStatus,
  pathwayCodeMatches,
} from '../data/icsCourses';
import { allCourses, CATALOG_TERM, CATALOG_SYNCED_AT } from '../data/courseCatalog';
import type { IcsCourse } from '../data/icsCourses';
import { parseMeetings } from './parse-meetings';
import type { MeetingData } from './parse-meetings';
import { seatStatus, type SeatStatus } from './seat-status';

/**
 * Normalized catalog derived from src/data/courseCatalog.ts. This is the single
 * place that interprets the raw TS data — both the Prisma seed and the
 * JSON/CSV export (src/export-catalog.ts) consume buildCatalog() so the two
 * import paths can never drift apart.
 *
 * All cross-entity links use natural keys (course code, CRN+term, pathway key)
 * so the same artifacts can be loaded into any database without depending on
 * Prisma-generated ids.
 *
 * Field ownership follows Banner's model: description, title, credits, and
 * prerequisites are COURSE-level (shared by every section); attributes,
 * grade modes, notes, instructor, meetings, and seat counts are SECTION-level
 * (they can differ per CRN).
 */

export type CatalogCourse = {
  code: string;
  subject: string;
  number: string;
  title: string;
  credits: string;
  description: string | null;
  gradeMode: string | null;
  attributes: string | null;
  notes: string | null;
  status: string;
  prereqText: string | null;
  /** True for pathway-required courses missing from the term catalog. */
  stub: boolean;
};

export type CatalogSection = {
  crn: string;
  term: string;
  number: string;
  participation: string;
  instructor: string | null;
  closed: boolean;
  notes: string | null;
  rating: string | null;
  /** Section-level Banner attributes (e.g. "WI, FQ") — may differ per CRN. */
  attributes: string | null;
  attrCodes: string[];
  gradeMode: string | null;
  /** Banner seat counts; null when the sync had no count row for the CRN. */
  seatsOpen: number | null;
  waitlistOpen: number | null;
  /** Derived with the shared rule in src/lib/seat-status.ts. */
  status: SeatStatus;
  courseCode: string;
};

export type CatalogMeeting = MeetingData & { crn: string; term: string };

export type CatalogPathway = {
  key: string;
  label: string;
  note: string | null;
  description: string | null;
};

/** Flat pathway -> course list used by the browser's pathway filter. */
export type CatalogPathwayCourse = {
  pathwayKey: string;
  courseCode: string;
};

export type CatalogRequirementGroup = {
  pathwayKey: string;
  order: number;
  title: string;
  hint: string | null;
  text: string | null;
};

export type CatalogRequirementCourse = {
  pathwayKey: string;
  groupOrder: number;
  courseCode: string;
};

export type Catalog = {
  term: string;
  syncedAt: string | null;
  courses: CatalogCourse[];
  sections: CatalogSection[];
  meetings: CatalogMeeting[];
  pathways: CatalogPathway[];
  pathwayCourses: CatalogPathwayCourse[];
  requirementGroups: CatalogRequirementGroup[];
  requirementCourses: CatalogRequirementCourse[];
};

/** A course-level field only survives when EVERY entry has the same value —
 *  if siblings differ or any sibling lacks a value, it stays section-specific
 *  (e.g. attributes, grade modes) instead of leaking onto the course. */
function commonValue(entries: IcsCourse[], pick: (e: IcsCourse) => string | undefined) {
  const values = entries.map(pick);
  return values.every((value) => value && value === values[0]) ? values[0]! : null;
}

function buildOfferings() {
  const byCode = new Map<string, IcsCourse[]>();
  for (const entry of allCourses) {
    byCode.set(entry.code, [...(byCode.get(entry.code) ?? []), entry]);
  }

  const courses: CatalogCourse[] = [];
  const sections: CatalogSection[] = [];
  const meetings: CatalogMeeting[] = [];

  for (const [code, entries] of byCode) {
    const first = entries[0];
    const [subject, number] = code.split(' ');
    courses.push({
      code,
      subject,
      number,
      title: first.title,
      credits: first.credits,
      description: first.description ?? null,
      gradeMode: commonValue(entries, (e) => e.gradeMode),
      attributes: commonValue(entries, (e) => e.attributes),
      // Catalog-only entries (no CRN) keep their notes on the course; offered
      // entries put notes on each section instead.
      notes: first.crn ? null : first.notes ?? null,
      status: courseStatus(code),
      prereqText: first.prerequisites ?? null,
      stub: false,
    });

    for (const entry of entries) {
      if (!entry.crn) continue;
      sections.push({
        crn: entry.crn,
        term: CATALOG_TERM,
        number: entry.section ?? '',
        participation: courseParticipation(entry),
        instructor: entry.faculty ?? null,
        closed: entry.closed ?? false,
        notes: entry.notes ?? null,
        rating: entry.rating ?? null,
        attributes: entry.attributes ?? null,
        attrCodes: entry.attrCodes ?? [],
        gradeMode: entry.gradeMode ?? null,
        seatsOpen: entry.seatsOpen ?? null,
        waitlistOpen: entry.waitlistOpen ?? null,
        status: seatStatus(entry),
        courseCode: code,
      });
      meetings.push(
        ...parseMeetings(entry.schedule).map((meeting) => ({
          ...meeting,
          crn: entry.crn!,
          term: CATALOG_TERM,
        })),
      );
    }
  }

  return { courses, sections, meetings };
}

/**
 * Pathways reference courses that aren't offered this term (e.g. ICS 235,
 * ICS 613) and therefore aren't in the catalog. Each unique code becomes a
 * stub Course row so pathway -> course links always resolve; stubs have no
 * sections, which is exactly what "not offered this term" means.
 */
function addStubCourses(courses: CatalogCourse[], codes: Set<string>) {
  const existing = new Set(courses.map((course) => course.code));

  // Mirror pathwayCodeMatches(): a suffix-less code like "ICS 691" borrows
  // its title from a same-subject catalog entry ("ICS 691B"/"ICS 691E").
  const stubTitle = (code: string) => {
    const [subject] = code.split(' ');
    const num = courseNumber(code);
    return courses.find(
      (course) =>
        course.subject === subject &&
        pathwayCodeMatches(code, course.code),
    )?.title ?? courses.find(
      (course) => course.subject === subject && courseNumber(course.code) === num,
    )?.title ?? code;
  };

  for (const code of codes) {
    if (existing.has(code)) continue;
    existing.add(code);
    const [subject, number] = code.split(' ');
    courses.push({
      code,
      subject,
      number,
      title: stubTitle(code),
      credits: '',
      description: null,
      gradeMode: null,
      attributes: null,
      notes: null,
      status: courseStatus(code),
      prereqText: null,
      stub: true,
    });
  }
}

export function buildCatalog(): Catalog {
  const { courses, sections, meetings } = buildOfferings();

  const pathways = DEGREE_PATHWAYS.map((pathway) => ({
    key: pathway.key,
    label: pathway.label,
    note: pathway.note ?? null,
    description: pathway.description ?? null,
  }));

  const pathwayCourses: CatalogPathwayCourse[] = [];
  const requirementGroups: CatalogRequirementGroup[] = [];
  const requirementCourses: CatalogRequirementCourse[] = [];
  const referencedCodes = new Set<string>();

  for (const pathway of DEGREE_PATHWAYS) {
    for (const courseCode of new Set(pathway.courses)) {
      pathwayCourses.push({ pathwayKey: pathway.key, courseCode });
      referencedCodes.add(courseCode);
    }
    pathway.requirements?.forEach((requirement, order) => {
      requirementGroups.push({
        pathwayKey: pathway.key,
        order,
        title: requirement.title,
        hint: requirement.hint ?? null,
        text: requirement.text ?? null,
      });
      for (const courseCode of requirement.courses ?? []) {
        requirementCourses.push({ pathwayKey: pathway.key, groupOrder: order, courseCode });
        referencedCodes.add(courseCode);
      }
    });
  }

  addStubCourses(courses, referencedCodes);

  return {
    term: CATALOG_TERM,
    syncedAt: CATALOG_SYNCED_AT ?? null,
    courses,
    sections,
    meetings,
    pathways,
    pathwayCourses,
    requirementGroups,
    requirementCourses,
  };
}
