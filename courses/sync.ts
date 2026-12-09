/**
 * Syncs UH Banner course data (via the public "UH Class Availability" API that
 * backs STAR GPS / Lamakū) into generated course modules and per-pathway
 * JSON catalogs.
 *
 * Run with:  npx tsx courses/sync.ts [termCode] [subjectCode|all]
 *
 *   npx tsx courses/sync.ts            # ICS only, Spring 2027 (202730)
 *   npx tsx courses/sync.ts 202710     # ICS only, Fall 2026
 *   npx tsx courses/sync.ts 202730 all # EVERY subject at MAN (~10+ min)
 *
 * Output:
 * - ICS mode  -> src/data/generated-ics-courses.ts  (export: icsCourses)
 * - all mode  -> src/data/generated-all-courses.ts  (export: allCourses)
 * - always    -> courses/<pathway-key>/catalog.json for each DEGREE_PATHWAYS
 *
 * Notes:
 * - The API is unauthenticated but blocks non-browser TLS fingerprints
 *   (curl fails; Node fetch works).
 * - 'all' mode fires 9 requests per subject (~160 subjects); a few run at a
 *   time. Banner is reportedly down ~2-5 AM HST; the client retries.
 * - GenEd requirement JSONs live in courses/gened.ts (separate scan).
 */

import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEGREE_PATHWAYS,
  courseStatus,
  pathwayCodeMatches,
  icsCourses as legacyCourses,
} from '../src/data/icsCourses';
import type { IcsCourse } from '../src/data/icsCourses';
import {
  apiGet,
  scope,
  sleep,
  courseCode,
  sectionCode,
  crnOf,
  toMinutes,
  meetingDays,
  meetingLocation,
  meetingScheduleString,
  deriveParticipation,
  isOnlineMeeting,
  isDatedMeeting,
  extractPrereqs,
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
import { beginPart, finishPart, stageFile } from './staging';
import { seatStatus } from '../src/lib/seat-status';

const TERM_CODE = process.argv[2] ?? '202730'; // Spring 2027
const CAMPUS_CODE = 'MAN'; // University of Hawaiʻi at Mānoa
const SUBJECT_ARG = process.argv[3] ?? 'ICS'; // 'all' = every MAN subject

// This script only ever writes the ICS module (or the all-subjects module in
// 'all' mode). Running it for a single non-ICS subject would silently
// overwrite generated-ics-courses.ts with the wrong data — refuse instead.
if (SUBJECT_ARG !== 'ICS' && SUBJECT_ARG !== 'all') {
  console.error(
    `Refusing to sync subject "${SUBJECT_ARG}": this script only supports ICS or 'all'. ` +
      `Non-ICS subjects come from courses/sync-gened.ts.`,
  );
  process.exit(1);
}

const ALL_MODE = SUBJECT_ARG === 'all';
const SUBJECT_CODE = ALL_MODE ? 'ALL' : SUBJECT_ARG;
// Env overrides exist so tests can redirect outputs to a temp dir.
const OUT_DIR = process.env.SYNC_PATHWAYS_DIR ?? join(process.cwd(), 'courses');
const GENERATED_FILE = process.env.SYNC_GENERATED_FILE
  ?? (ALL_MODE
    ? join(process.cwd(), 'src/data/generated-all-courses.ts')
    : join(process.cwd(), 'src/data/generated-ics-courses.ts'));
const EXPORT_NAME = ALL_MODE ? 'allCourses' : 'icsCourses';
const SUBJECT_CONCURRENCY = 4;
const DELAY_BETWEEN_SUBJECTS_MS = 150;

// ICS mode is one part of the published catalog: its outputs are staged and
// only go live through courses/publish.ts. 'all' mode isn't part of the
// published catalog and still writes directly.
if (!ALL_MODE) beginPart('ics');

// ---------- fetch ----------

let subjectCodes: string[];
if (ALL_MODE) {
  console.log(`Fetching subject list for ${CAMPUS_CODE}, term ${TERM_CODE}...`);
  const subjects = await apiGet<SubjectRow[]>('/subjects', scope(TERM_CODE, CAMPUS_CODE));
  subjectCodes = [
    ...new Set(
      subjects
        .filter((s) => s.ssbsectCampCode === CAMPUS_CODE && s.stvsubjCode)
        .map((s) => s.stvsubjCode as string),
    ),
  ].sort();
  console.log(`${subjectCodes.length} subjects to scan.`);
} else {
  subjectCodes = [SUBJECT_CODE];
  console.log(`Fetching ${SUBJECT_CODE} sections for term ${TERM_CODE}, campus ${CAMPUS_CODE}...`);
}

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

// Bounded-concurrency scan; results concatenated (CRNs are globally unique).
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
      if (ALL_MODE && scanned % 20 === 0) {
        console.log(`  ...${scanned}/${subjectCodes.length} subjects`);
      }
    } catch (err) {
      failedSubjects.push(code);
      console.warn(`  ! ${code}: ${(err as Error).message}`);
    }
    await sleep(DELAY_BETWEEN_SUBJECTS_MS);
  }
}
await Promise.all(Array.from({ length: SUBJECT_CONCURRENCY }, worker));

// Non-ICS courses required by ICS degree pathways (related math requirements
// and allowed electives like ECE 406). These aren't GenEd-tagged so they don't
// come through sync-gened.ts — fetch their whole subjects and keep only the
// needed course codes. Auxiliary rows (meetings, counts, ...) are kept whole;
// they're only looked up by the CRNs of the kept sections.
const RELATED_SUBJECT_CODES: Record<string, Set<string>> = {
  MATH: new Set([
    'MATH 215', 'MATH 216', 'MATH 241', 'MATH 242',
    'MATH 251A', 'MATH 252A',
    'MATH 301', 'MATH 307', 'MATH 311', 'MATH 372',
  ]),
  ECE: new Set(['ECE 406']),
};
if (!ALL_MODE) {
  for (const [subj, wanted] of Object.entries(RELATED_SUBJECT_CODES)) {
    try {
      const data = await fetchSubject(subj);
      for (const key of Object.keys(merged) as (keyof RawData)[]) {
        if (key === 'courses') continue;
        merged[key].push(...(data[key] as never[]));
      }
      const kept = data.courses.filter((r) => wanted.has(sectionCode(r)));
      merged.courses.push(...kept);
      console.log(`  related ${subj}: kept ${kept.length} sections`);
    } catch (err) {
      failedSubjects.push(`related ${subj}`);
      console.warn(`  ! related ${subj}: ${(err as Error).message}`);
    }
  }
}

const { courses, meetings, counts, instructors, sectionDescs, notes, courseDescs, grading, attribs } = merged;
console.log(
  `Got ${courses.length} sections, ${meetings.length} meetings, ${counts.length} seat counts` +
    (ALL_MODE ? ` across ${scanned} subjects` : ''),
);

// ---------- indexes ----------

const meetingsByCrn = groupBy(meetings, (m) => crnOf(m));
const countsByCrn = new Map(counts.map((c) => [String(c.crn), c]));
const instructorByCrn = new Map(
  instructors.map((i) => [
    crnOf(i),
    [i.spridenFirstName, i.spridenLastName].filter(Boolean).join(' '),
  ]),
);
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

type SectionInfo = {
  row: CourseRow;
  crn: string;
  code: string;
  sectionMeetings: MeetingRow[];
  count?: CountRow;
  instructor: string;
  sectionNotes: string;
  gradeModes: string[];
  attributes: string;
  attrCodes: string[];
};

function buildSectionInfo(row: CourseRow): SectionInfo {
  const crn = String(row.ssbsectCrn1 ?? '');
  const sectionAttribs = attribsByCrn.get(crn) ?? [];
  return {
    row,
    crn,
    code: sectionCode(row),
    sectionMeetings: meetingsByCrn.get(crn) ?? [],
    count: countsByCrn.get(crn),
    instructor: instructorByCrn.get(crn) ?? '',
    sectionNotes: cleanBannerText(
      [
        ...(descsByCrn.get(crn) ?? []).map((d) => d.text ?? ''),
        ...(notesByCrn.get(crn) ?? []).map((d) => d.text ?? ''),
      ].join(' '),
    ),
    gradeModes: [
      ...new Set(
        (gradingByCrn.get(crn) ?? [])
          .map((g) => g.desc ?? g.gmodCode ?? '')
          .filter(Boolean),
      ),
    ],
    attributes: [
      ...new Set(sectionAttribs.map((a) => a.desc ?? a.attrCode ?? '').filter(Boolean)),
    ].join(', '),
    attrCodes: [
      ...new Set(sectionAttribs.map((a) => a.attrCode ?? a.code ?? '').filter(Boolean)),
    ],
  };
}

const sectionInfos = allSections.map(buildSectionInfo);
const byCourseCode = groupBy(sectionInfos, (s) => s.code);

// ---------- IcsCourse[] for the app ----------

// The Banner API has no structured prerequisites endpoint — course-desc embeds
// them in free text ("Pre: ..."). Carry over the curated prerequisites from the
// hand-transcribed icsCourses.ts data, keyed by course code (course-level, so
// the first non-empty entry per code wins). Only ICS codes have curated data.
const prereqByCode = new Map<string, string>();
for (const c of legacyCourses) {
  if (c.prerequisites && !prereqByCode.has(c.code)) {
    prereqByCode.set(c.code, c.prerequisites);
  }
}

const icsEntries: IcsCourse[] = sectionInfos.map((s) => {
  const scheduleParts = s.sectionMeetings.map(meetingScheduleString).filter(Boolean);
  const courseDesc = descByCourseCode.get(s.code);
  return {
    code: s.code,
    title: s.row.title ?? s.code,
    crn: s.crn,
    section: s.row.ssbsectSeqNumb1,
    credits: String(s.row.creditHrLow ?? s.row.billHrLow ?? ''),
    gradeMode: s.gradeModes.filter((g) => g !== 'Audit').join(', ') || undefined,
    attributes: s.attributes || undefined,
    attrCodes: s.attrCodes.length ? s.attrCodes : undefined,
    participation: deriveParticipation(s.sectionMeetings),
    schedule: scheduleParts.length ? scheduleParts.join(' + ') : 'TBA',
    faculty: s.instructor || undefined,
    // description = course-level catalog text only; section notes/topics
    // stay on the section (notes) so they don't bleed across CRNs.
    description: courseDesc || undefined,
    notes: s.sectionNotes || undefined,
    prerequisites:
      prereqByCode.get(s.code) ||
      extractPrereqs(courseDesc, s.code.split(' ')[0]) ||
      undefined,
    seatsOpen: s.count?.seatsAvail,
    waitlistOpen: s.count?.waitAvail,
    closed: s.row.cstaCode === 'C' || s.row.sstsCode === 'C',
  };
});

icsEntries.sort((a, b) =>
  a.code === b.code
    ? (a.crn ?? '').localeCompare(b.crn ?? '')
    : a.code.localeCompare(b.code),
);

// ---------- validate before writing ----------
// An incomplete snapshot must never replace the last good catalog: if any
// subject failed or the requested subject itself came back empty, keep the
// existing files and exit nonzero so automation notices. The related
// MATH/ECE rows don't count — an empty-but-successful ICS response with
// MATH/ECE rows is still an incomplete ICS snapshot.
const subjectEntries = ALL_MODE
  ? icsEntries.length
  : icsEntries.filter((e) => e.code.startsWith(`${SUBJECT_CODE} `)).length;
if (failedSubjects.length > 0 || subjectEntries === 0) {
  console.error(
    `\nABORTED: incomplete snapshot — ` +
      `${failedSubjects.length} subject(s) failed` +
      `${failedSubjects.length ? ` (${failedSubjects.join(', ')})` : ''}` +
      `${subjectEntries === 0 ? ` and zero ${SUBJECT_CODE} sections returned` : ''}.` +
      ` Existing catalog files left untouched.`,
  );
  process.exit(1);
}

// ---------- write generated module ----------

/** Writes via a temp file + rename so a crash mid-write can't leave a
 *  truncated generated module behind. */
function writeAtomic(path: string, content: string) {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, content);
  renameSync(tmp, path);
}

const writtenFiles: string[] = [];
/** ICS mode stages (publish.ts promotes); 'all' mode writes in place. */
function writeOutput(path: string, content: string) {
  if (ALL_MODE) writeAtomic(path, content);
  else writtenFiles.push(stageFile(path, content));
}

const SYNCED_AT = new Date().toISOString();
const generated = `// AUTO-GENERATED by courses/sync.ts — do not edit.
// Source: UH Banner "UH Class Availability" API, term ${TERM_CODE}, campus ${CAMPUS_CODE}${ALL_MODE ? ', all subjects' : ', ICS only'}.
// Regenerate with: npx tsx courses/sync.ts ${TERM_CODE} ${SUBJECT_ARG}
import type { IcsCourse } from './icsCourses';

export const catalogTerm = '${TERM_CODE}';
export const catalogSyncedAt = '${SYNCED_AT}';

export const ${EXPORT_NAME}: IcsCourse[] = ${JSON.stringify(icsEntries, null, 2)};
`;
mkdirSync(join(process.cwd(), 'src/data'), { recursive: true });
writeOutput(GENERATED_FILE, generated);
console.log(`Wrote ${icsEntries.length} course entries -> ${GENERATED_FILE}${ALL_MODE ? '' : '.next'}`);

// ---------- pathway JSON catalogs ----------

let totalMissing = 0;

for (const pathway of DEGREE_PATHWAYS) {
  const wanted = new Set(pathway.courses ?? []);
  const found = new Map<string, SectionInfo[]>();
  const missing: string[] = [];

  // Suffix-aware matching: a suffix-less requirement like 'ICS 691' is
  // satisfied by suffixed sections ('ICS 691B'/'ICS 691E'); explicitly
  // suffixed requirements stay exact (pathwayCodeMatches).
  const offeredCodes = [...byCourseCode.keys()];
  for (const code of wanted) {
    const infos = offeredCodes
      .filter((actual) => pathwayCodeMatches(code, actual))
      .flatMap((actual) => byCourseCode.get(actual) ?? []);
    if (infos.length) found.set(code, infos);
    else missing.push(code);
  }
  totalMissing += missing.length;

  const catalog = [...found.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, infos]) => {
      const first = infos[0].row;
      return {
        code,
        title: first.title ?? code,
        credits: String(first.creditHrLow ?? first.billHrLow ?? ''),
        description: descByCourseCode.get(code) ?? null,
        status: courseStatus(code),
        sections: infos.map((s) => {
          const closed = s.row.cstaCode === 'C' || s.row.sstsCode === 'C';
          return {
            crn: s.crn,
            number: s.row.ssbsectSeqNumb1 ?? '',
            instructor: s.instructor || null,
            participation: deriveParticipation(s.sectionMeetings),
            status: seatStatus({
              closed,
              seatsOpen: s.count?.seatsAvail,
              waitlistOpen: s.count?.waitAvail,
            }),
            closed,
            seats: s.count
              ? {
                  enrolled: s.count.enrl ?? null,
                  maxEnrollment: s.count.maxEnrl ?? null,
                  seatsAvailable: s.count.seatsAvail ?? null,
                  waitlistAvailable: s.count.waitAvail ?? null,
                  waitlistCount: s.count.waitCount ?? null,
                }
              : null,
            notes: s.sectionNotes || null,
            gradeModes: s.gradeModes,
            attributes: s.attributes || null,
            meetings: s.sectionMeetings.map((m) => ({
              days: meetingDays(m),
              date: isDatedMeeting(m) ? (m.startDate ?? null) : null,
              startMin: toMinutes(m.beginTime),
              endMin: toMinutes(m.endTime),
              location: meetingLocation(m),
              online: isOnlineMeeting(m),
              scheduleCode: m.schdCode ?? null,
            })),
          };
        }),
      };
    });

  const dir = join(OUT_DIR, pathway.key);
  mkdirSync(dir, { recursive: true });
  writeOutput(
    join(dir, 'catalog.json'),
    `${JSON.stringify(
      {
        pathway: { key: pathway.key, label: pathway.label },
        term: { code: TERM_CODE, campus: CAMPUS_CODE, subject: SUBJECT_CODE },
        syncedAt: new Date().toISOString(),
        courses: catalog,
        missing,
      },
      null,
      2,
    )}\n`,
  );

  console.log(
    `${pathway.key}: ${catalog.length} courses, ` +
      `${catalog.reduce((n, c) => n + c.sections.length, 0)} sections` +
      (missing.length ? `, missing: ${missing.join(', ')}` : ''),
  );
}

if (!ALL_MODE) {
  finishPart({ part: 'ics', term: TERM_CODE, syncedAt: SYNCED_AT, rows: subjectEntries, files: writtenFiles });
}

console.log(`\nDone. Pathway catalogs in ${OUT_DIR}/<pathway>/catalog.json`);
if (totalMissing) console.log(`${totalMissing} pathway course codes had no sections this term.`);
if (!ALL_MODE) console.log('Staged — run `npx tsx courses/publish.ts` once all syncs finish.');
