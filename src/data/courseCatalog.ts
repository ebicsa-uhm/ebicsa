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
import { termLabel } from '../lib/catalog-term';

// One published catalog = one term. courses/publish.ts only promotes a
// complete same-term refresh, but reject a mixed or unsupported pair here
// too so the export, the seed, and the build all refuse it.
if (icsTerm !== genEdTerm) {
  throw new Error(
    `Mixed catalog terms: generated-ics-courses.ts is ${icsTerm}, generated-gened-courses.ts is ${genEdTerm}. ` +
      'Re-run the refresh and courses/publish.ts so both come from one term.',
  );
}
termLabel(icsTerm);

// Pathway-related non-ICS courses (MATH/ECE) are fetched by sync.ts AND may
// carry GenEd tags, so they can appear in both files — dedupe by CRN, keeping
// the ICS-synced entry (it has merged prerequisites).
const icsCrns = new Set(icsCourses.map((c) => c.crn).filter(Boolean));

const generatedEntries: IcsCourse[] = [
  ...icsCourses,
  ...genEdCourses.filter((c) => !c.crn || !icsCrns.has(c.crn)),
];

// Courses known to the catalog but not offered this term. They must stay in
// the catalog so checklists, lookup, and pathway references keep working
// even when Banner schedules zero sections for them. That includes curated
// catalog-only entries (no CRN) AND known courses whose last section
// disappeared from Banner (e.g. ICS 499): those keep their course-level
// fields only — the vanished CRN, schedule, instructor, and seats are dropped.
const generatedCodes = new Set(generatedEntries.map((c) => c.code));
const catalogOnlyByCode = new Map<string, IcsCourse>();
for (const c of legacyIcsCourses) {
  if (generatedCodes.has(c.code) || catalogOnlyByCode.has(c.code)) continue;
  catalogOnlyByCode.set(
    c.code,
    c.crn
      ? {
          code: c.code,
          title: c.title,
          credits: c.credits,
          gradeMode: c.gradeMode,
          description: c.description,
          prerequisites: c.prerequisites,
          notes: `Not offered in ${termLabel(icsTerm)}`,
          closed: true,
        }
      : c,
  );
}
const catalogOnly: IcsCourse[] = [...catalogOnlyByCode.values()];

export const allCourses: IcsCourse[] = [...generatedEntries, ...catalogOnly];

/** Term + sync time of the complete snapshot, surfaced in the UI so students
 *  know how fresh the listings are. A snapshot is only as fresh as its
 *  oldest part, so this is the earlier of the two sync times. */
export const CATALOG_TERM = icsTerm;
export const CATALOG_SYNCED_AT = [icsSynced, genEdSynced]
  .filter(Boolean)
  .sort()[0];
