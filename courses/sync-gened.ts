/**
 * Syncs every UH Banner subject EXCEPT ICS into src/data/generated-gened-courses.ts
 * as `genEdCourses` — the non-ICS half of the course catalog. Only sections
 * carrying a GenEd / Focus / Hawaiian-or-second-language attribute code are
 * kept (see GENED_CODES below), so the list matches what ICS students actually
 * need to graduate. Sections carry `attrCodes` so the course browser can
 * filter by requirement.
 *
 * Run with:  npx tsx courses/sync-gened.ts [termCode]
 *            npx tsx courses/sync-gened.ts 202730   (default: Spring 2027)
 *
 * Notes:
 * - Same public "UH Class Availability" API as courses/sync.ts; ~9 requests
 *   per subject across ~160 subjects, a few at a time. Takes several minutes.
 * - ICS is excluded here — ICS sections come from courses/sync.ts
 *   (generated-ics-courses.ts) which also merges curated prerequisites.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  apiGet,
  scope,
  sleep,
  courseCode,
  sectionCode,
  crnOf,
  meetingScheduleString,
  deriveParticipation,
  extractPrereqs,
  inheritContinuationDescription,
  cleanBannerText,
  groupBy,
} from './banner';
import type {
  CourseRow,
  MeetingRow,
  CountRow,
  InstructorRow,
  DescRow,
  CourseDescRow,
  GradingRow,
  AttribRow,
  SubjectRow,
} from './banner';
import type { IcsCourse } from '../src/data/icsCourses';
import { beginPart, finishPart, stageFile } from './staging';

const TERM_CODE = process.argv[2] ?? '202730';
const CAMPUS_CODE = 'MAN';
const EXCLUDE_SUBJECT = 'ICS';
// Env override exists so tests can redirect the output to a temp dir.
const OUT_FILE = process.env.SYNC_GENED_FILE
  ?? join(process.cwd(), 'src/data/generated-gened-courses.ts');
const SUBJECT_CONCURRENCY = 4;
const DELAY_BETWEEN_SUBJECTS_MS = 150;

// UH Mānoa GenEd attribute codes (manoa.hawaii.edu/gened). Mirrors the
// `codes` lists in courses/gened.ts REQUIREMENTS — keep them in sync.
// Foundations: FW FQ FS FGA FGB FGC
// Diversification: DA DH DL DS DB DP DY
// Focus: E ETH H HAP O OC W WI
// Hawaiian / second language: HSL
const GENED_CODES = new Set([
  'FW', 'FQ', 'FS',
  'FGA', 'FGB', 'FGC',
  'DA', 'DH', 'DL', 'DS', 'DB', 'DP', 'DY',
  'E', 'ETH', 'H', 'HAP', 'O', 'OC', 'W', 'WI',
  'HSL',
]);

// Staged part of the published catalog — see courses/staging.ts.
beginPart('gened');

console.log(`Fetching subject list for ${CAMPUS_CODE}, term ${TERM_CODE}...`);
const subjects = await apiGet<SubjectRow[]>('/subjects', scope(TERM_CODE, CAMPUS_CODE));
const subjectCodes = [
  ...new Set(
    subjects
      .filter((s) => s.ssbsectCampCode === CAMPUS_CODE && s.stvsubjCode)
      .map((s) => s.stvsubjCode as string),
  ),
]
  .filter((c) => c !== EXCLUDE_SUBJECT)
  .sort();
console.log(`${subjectCodes.length} non-ICS subjects to scan.`);

type RawData = {
  courses: CourseRow[];
  meetings: MeetingRow[];
  counts: CountRow[];
  instructors: InstructorRow[];
  sectionDescs: DescRow[];
  notes: DescRow[];
  courseDescs: CourseDescRow[];
  grading: GradingRow[];
  attribs: AttribRow[];
};

const empty: RawData = {
  courses: [], meetings: [], counts: [], instructors: [],
  sectionDescs: [], notes: [], courseDescs: [], grading: [], attribs: [],
};

async function fetchSubject(subjectCode: string): Promise<RawData> {
  const p = scope(TERM_CODE, CAMPUS_CODE, subjectCode);
  const [courses, meetings, counts, instructors, sectionDescs, notes, courseDescs, grading, attribs] =
    await Promise.all([
      apiGet<CourseRow[]>('/courses', p),
      apiGet<MeetingRow[]>('/meetings', p),
      apiGet<CountRow[]>('/section-counts', p),
      apiGet<InstructorRow[]>('/base-section', p),
      apiGet<DescRow[]>('/section-desc', p),
      apiGet<DescRow[]>('/section-notes', p),
      apiGet<CourseDescRow[]>('/course-desc', p),
      apiGet<GradingRow[]>('/course-grading', p),
      apiGet<AttribRow[]>('/section-attrib', p),
    ]);
  return { courses, meetings, counts, instructors, sectionDescs, notes, courseDescs, grading, attribs };
}

// Every failed subject is recorded — an incomplete snapshot must never
// replace the last good catalog, so any failure aborts before writing.
const merged: RawData = { ...empty };
const failedSubjects: string[] = [];
let scanned = 0;
let nextIdx = 0;
async function worker() {
  while (nextIdx < subjectCodes.length) {
    const code = subjectCodes[nextIdx++];
    try {
      const data = await fetchSubject(code);
      for (const key of Object.keys(merged) as (keyof RawData)[]) {
        merged[key].push(...(data[key] as never[]));
      }
      scanned++;
      if (scanned % 20 === 0) console.log(`  ...${scanned}/${subjectCodes.length} subjects`);
    } catch (err) {
      failedSubjects.push(code);
      console.warn(`  ! ${code}: ${(err as Error).message}`);
    }
    await sleep(DELAY_BETWEEN_SUBJECTS_MS);
  }
}
await Promise.all(Array.from({ length: SUBJECT_CONCURRENCY }, worker));

const { courses, meetings, counts, instructors, sectionDescs, notes, courseDescs, grading, attribs } = merged;
console.log(
  `Got ${courses.length} sections, ${meetings.length} meetings, ${counts.length} seat counts`,
);

// ---------- indexes ----------

const meetingsByCrn = groupBy(meetings, (m) => crnOf(m));
const countsByCrn = new Map(counts.map((c) => [String(c.crn), c]));
const instructorsByCrn = groupBy(instructors, (i) => crnOf(i));
const descsByCrn = groupBy(sectionDescs, (d) => crnOf(d));
const notesByCrn = groupBy(notes, (d) => crnOf(d));
const gradingByCrn = groupBy(grading, (g) => crnOf(g));
const attribsByCrn = groupBy(attribs, (a) => crnOf(a));
const descByCourseCode = new Map(
  courseDescs.map((d) => [courseCode(d), (d.textNarrative ?? '').trim()]),
);

// Dedupe section rows by CRN (the endpoint can repeat a section).
const sectionsByCrn = new Map<string, CourseRow>();
for (const row of courses) {
  const crn = String(row.ssbsectCrn1 ?? '');
  if (crn && !sectionsByCrn.has(crn)) sectionsByCrn.set(crn, row);
}
const allSections = [...sectionsByCrn.values()];

// ---------- per-section assembly ----------

const entries: IcsCourse[] = allSections.map((row) => {
  const crn = String(row.ssbsectCrn1 ?? '');
  const code = sectionCode(row);
  const sectionMeetings = meetingsByCrn.get(crn) ?? [];
  const count = countsByCrn.get(crn);
  const sectionAttribs = attribsByCrn.get(crn) ?? [];
  const scheduleParts = sectionMeetings.map(meetingScheduleString).filter(Boolean);
  const gradeModes = [
    ...new Set(
      (gradingByCrn.get(crn) ?? [])
        .map((g) => g.desc ?? g.gmodCode ?? '')
        .filter(Boolean),
    ),
  ];
  const attributes = [
    ...new Set(sectionAttribs.map((a) => a.desc ?? a.attrCode ?? '').filter(Boolean)),
  ].join(', ');
  const attrCodes = [
    ...new Set(sectionAttribs.map((a) => a.attrCode ?? a.code ?? '').filter(Boolean)),
  ];
  // Section notes are real course info (placement tests, streaming details)
  // but arrive as Banner markup/sigils — clean them and keep them on the
  // section (notes), separate from the course-level description.
  const sectionNotes = cleanBannerText(
    [
      ...(descsByCrn.get(crn) ?? []).map((d) => d.text ?? ''),
      ...(notesByCrn.get(crn) ?? []).map((d) => d.text ?? ''),
    ].join(' '),
  );
  const courseDesc = descByCourseCode.get(code);

  return {
    code,
    title: row.title ?? code,
    crn,
    section: row.ssbsectSeqNumb1,
    credits: String(row.creditHrLow ?? row.billHrLow ?? ''),
    gradeMode: gradeModes.filter((g) => g !== 'Audit').join(', ') || undefined,
    attributes: attributes || undefined,
    attrCodes: attrCodes.length ? attrCodes : undefined,
    participation: deriveParticipation(sectionMeetings),
    schedule: scheduleParts.length ? scheduleParts.join(' + ') : 'TBA',
    faculty:
      [
        ...new Set(
          (instructorsByCrn.get(crn) ?? [])
            .map((i) => [i.spridenFirstName, i.spridenLastName].filter(Boolean).join(' '))
            .filter(Boolean),
        ),
      ].join(', ') || undefined,
    description: courseDesc || undefined,
    notes: sectionNotes || undefined,
    prerequisites:
      extractPrereqs(courseDesc, code.split(' ')[0]) || undefined,
    seatsOpen: count?.seatsAvail,
    waitlistOpen: count?.waitAvail,
    enrolled: count?.enrl,
    maxEnrollment: count?.maxEnrl,
    waitlistCount: count?.waitCount,
    closed: row.cstaCode === 'C' || row.sstsCode === 'C',
  };
});

entries.sort((a, b) =>
  a.code === b.code
    ? (a.crn ?? '').localeCompare(b.crn ?? '')
    : a.code.localeCompare(b.code),
);

// Keep only sections that satisfy a GenEd/Focus/HSL requirement — the rest of
// the catalog isn't needed for ICS degree planning. Prerequisites are NOT
// used to filter: students may already hold credit for a course whose
// prerequisites sit outside this snapshot, so every tagged offering stays
// listed and its "Pre:" text is carried on `prerequisites` for display.
const tagged = entries.filter((e) =>
  (e.attrCodes ?? []).some((c) => GENED_CODES.has(c)),
);
console.log(
  `Filtered ${entries.length} sections -> ${tagged.length} GenEd-tagged sections`,
);

// Language-style sequences ship bare "Continuation of 101." descriptions
// with no topical content. Borrow the referenced course's description when
// the remainder is thin (e.g. CHN 102 <- CHN 101).
const descByCode = new Map<string, string>();
for (const e of tagged) {
  if (e.description && !descByCode.has(e.code)) descByCode.set(e.code, e.description);
}
for (const e of tagged) {
  e.description = inheritContinuationDescription(e.description, e.code, descByCode);
}

// ---------- validate before writing ----------
// An incomplete snapshot must never replace the last good catalog: if any
// subject failed or nothing came back, keep the existing file and exit
// nonzero so automation notices.
if (failedSubjects.length > 0 || tagged.length === 0) {
  console.error(
    `\nABORTED: incomplete snapshot — ` +
      `${failedSubjects.length} subject(s) failed` +
      `${failedSubjects.length ? ` (${failedSubjects.join(', ')})` : ''}` +
      `${tagged.length === 0 ? ' and zero GenEd sections returned' : ''}.` +
      ` Existing catalog file left untouched.`,
  );
  process.exit(1);
}

// ---------- write generated module (staged) ----------

const SYNCED_AT = new Date().toISOString();
mkdirSync(join(process.cwd(), 'src/data'), { recursive: true });
const generated = `// AUTO-GENERATED by courses/sync-gened.ts — do not edit.
// Source: UH Banner "UH Class Availability" API, term ${TERM_CODE}, campus ${CAMPUS_CODE},
// every subject except ${EXCLUDE_SUBJECT}.
// Regenerate with: npx tsx courses/sync-gened.ts ${TERM_CODE}
import type { IcsCourse } from './icsCourses';

export const catalogTerm = '${TERM_CODE}';
export const catalogSyncedAt = '${SYNCED_AT}';

export const genEdCourses: IcsCourse[] = ${JSON.stringify(tagged, null, 2)};
`;
stageFile(OUT_FILE, generated);
finishPart({ part: 'gened', term: TERM_CODE, syncedAt: SYNCED_AT, rows: tagged.length, files: [OUT_FILE] });
console.log(`Staged ${tagged.length} GenEd course entries -> ${OUT_FILE}.next`);

// Quick GenEd coverage report: how many entries carry each attribute code.
const attrCounts = new Map<string, number>();
for (const e of tagged) {
  for (const code of e.attrCodes ?? []) attrCounts.set(code, (attrCounts.get(code) ?? 0) + 1);
}
const top = [...attrCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25);
console.log('Top attribute codes:', top.map(([c, n]) => `${c}:${n}`).join('  '));
