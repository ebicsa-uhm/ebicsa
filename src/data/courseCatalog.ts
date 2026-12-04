// Merged course catalog: ICS sections (courses/sync.ts) + every other
// subject's sections (courses/sync-gened.ts). Both are IcsCourse[] so all
// existing helpers (courseStatus, sectionStatus, ...) work unchanged.
import { icsCourses } from './generated-ics-courses';
import { genEdCourses } from './generated-gened-courses';
import type { IcsCourse } from './icsCourses';

// Pathway-related non-ICS courses (MATH/ECE) are fetched by sync.ts AND may
// carry GenEd tags, so they can appear in both files — dedupe by CRN, keeping
// the ICS-synced entry (it has merged prerequisites).
const icsCrns = new Set(icsCourses.map((c) => c.crn).filter(Boolean));

export const allCourses: IcsCourse[] = [
  ...icsCourses,
  ...genEdCourses.filter((c) => !c.crn || !icsCrns.has(c.crn)),
];
