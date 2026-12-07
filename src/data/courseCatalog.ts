// Merged course catalog: ICS sections (courses/sync.ts) + every other
// subject's sections (courses/sync-gened.ts). Both are IcsCourse[] so all
// existing helpers (courseStatus, sectionStatus, ...) work unchanged.
import { icsCourses, catalogTerm as icsTerm, catalogSyncedAt as icsSynced } from './generated-ics-courses';
import {
  genEdCourses,
  catalogTerm as genEdTerm,
  catalogSyncedAt as genEdSynced,
} from './generated-gened-courses';
import { icsCourses as legacyIcsCourses } from './icsCourses';
import type { IcsCourse } from './icsCourses';

// Pathway-related non-ICS courses (MATH/ECE) are fetched by sync.ts AND may
// carry GenEd tags, so they can appear in both files — dedupe by CRN, keeping
// the ICS-synced entry (it has merged prerequisites).
const icsCrns = new Set(icsCourses.map((c) => c.crn).filter(Boolean));

const generatedEntries: IcsCourse[] = [
  ...icsCourses,
  ...genEdCourses.filter((c) => !c.crn || !icsCrns.has(c.crn)),
];

// Courses known to the catalog but not offered this term (the curated
// catalog-only entries in icsCourses.ts — no CRN, closed: true). They must
// stay in the catalog so checklists, lookup, and pathway references keep
// working even when Banner schedules zero sections for them.
const generatedCodes = new Set(generatedEntries.map((c) => c.code));
const catalogOnly: IcsCourse[] = legacyIcsCourses.filter(
  (c) => !c.crn && !generatedCodes.has(c.code),
);

export const allCourses: IcsCourse[] = [...generatedEntries, ...catalogOnly];

/** Term + last successful sync time for the generated data, surfaced in the
 *  UI so students know how fresh the listings are. */
export const CATALOG_TERM = icsTerm ?? genEdTerm;
export const CATALOG_SYNCED_AT = [icsSynced, genEdSynced]
  .filter(Boolean)
  .sort()
  .pop();
