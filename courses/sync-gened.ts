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

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  apiGet,
  scope,
  sleep,
  courseCode,
  sectionCode,
  crnOf,
  // toMinutes,
  // meetingDays,
  // meetingLocation,
  meetingScheduleString,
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

const TERM_CODE = process.argv[2] ?? '202730';
const CAMPUS_CODE = 'MAN';
const EXCLUDE_SUBJECT = 'ICS';
const OUT_FILE = join(process.cwd(), 'src/data/generated-gened-courses.ts');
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

const merged: RawData = { ...empty };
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
  const hasMeetings = sectionMeetings.length > 0;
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
  // but arrive as Banner markup/sigils — clean them and fold into the
  // description instead of rendering them as a separate wall of text.
  const sectionNotes = cleanBannerText(
    [
      ...(descsByCrn.get(crn) ?? []).map((d) => d.text ?? ''),
      ...(notesByCrn.get(crn) ?? []).map((d) => d.text ?? ''),
    ].join(' '),
  );
  const description =
    [descByCourseCode.get(code), sectionNotes || undefined]
      .filter(Boolean)
      .join('\n\n') || undefined;

  return {
    code,
    title: row.title ?? code,
    crn,
    section: row.ssbsectSeqNumb1,
    credits: String(row.creditHrLow ?? row.billHrLow ?? ''),
    gradeMode: gradeModes.filter((g) => g !== 'Audit').join(', ') || undefined,
    attributes: attributes || undefined,
    attrCodes: attrCodes.length ? attrCodes : undefined,
    participation: hasMeetings ? 'In-Person' : 'Online',
    schedule: scheduleParts.length ? scheduleParts.join(' + ') : 'Online async',
    faculty:
      [
        ...new Set(
          (instructorsByCrn.get(crn) ?? [])
            .map((i) => [i.spridenFirstName, i.spridenLastName].filter(Boolean).join(' '))
            .filter(Boolean),
        ),
      ].join(', ') || undefined,
    description,
    seatsOpen: count?.seatsAvail,
    waitlistOpen: count?.waitAvail,
    closed: row.cstaCode === 'C' || row.sstsCode === 'C',
  };
});

entries.sort((a, b) =>
  a.code === b.code
    ? (a.crn ?? '').localeCompare(b.crn ?? '')
    : a.code.localeCompare(b.code),
);

// Keep only sections that satisfy a GenEd/Focus/HSL requirement — the rest of
// the catalog isn't needed for ICS degree planning.
const tagged = entries.filter((e) =>
  (e.attrCodes ?? []).some((c) => GENED_CODES.has(c)),
);
console.log(
  `Filtered ${entries.length} sections -> ${tagged.length} GenEd-tagged sections`,
);

// ---------- prerequisite pruning ----------
// A non-ICS course that requires another course can't be registered for
// unless that prerequisite is also in the catalog — same-alpha chains like
// "ACC 418 Auditing (Pre: 323 and 409)" are unreachable once ACC 323/409 are
// filtered out. Parse "Pre:" clauses from descriptions, then drop courses
// whose course prereqs aren't satisfiable, iterating to a fixpoint so
// dependents of pruned courses drop on later passes.
//
// Clause handling (free-text Banner descriptions are fuzzy, so this is a
// heuristic):
// - consent / standing / equivalent / permission / waiver / "or higher"
//   alternatives mean a non-course path exists -> never prunes.
// - "or" directly between two course refs -> alternatives (any one satisfies).
// - otherwise every referenced course is required.
// - bare numbers inherit the alpha of the nearest preceding explicit code,
//   defaulting to the course's own alpha ("Pre: 323" in ACC 418 -> ACC 323).

const PREREQ_SKIP = /consent|equivalent|standing|permission|waiver|exam|or\s+(?:higher|above)\b/i;
const COURSE_REF = /(?:\b([A-Z]{2,5})\s+)?(\d{3}[A-Z]?)(?![\d-])/g;
// "or" counts as a course alternative only when it sits between two course
// refs: a digit/letter before it ("244 or", "171/L or") and an optional
// ALPHA + digit after ("or FSHN 244", "or 241"). This rejects "C- or better",
// "or consent", "or concurrent", "or higher".
const OR_BETWEEN_REFS = /[\dA-Z]\s+or\s+(?:[A-Z]{2,5}\s+)?\d/i;

function prereqClauses(description: string | undefined): string[] {
  if (!description) return [];
  const out: string[] = [];
  const re = /pre(?:requisite)?s?\s*:/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(description))) {
    out.push(description.slice(m.index + m[0].length).split(/[.\n]/)[0]);
  }
  return out;
}

/** Returns the course codes referenced by one "Pre:" clause, or null when the
 *  clause has no course refs (pure standing/consent text). */
function clauseCourseRefs(clause: string, homeAlpha: string): string[] | null {
  const codes: string[] = [];
  let lastAlpha = homeAlpha;
  COURSE_REF.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = COURSE_REF.exec(clause))) {
    const after = clause.slice(m.index + m[0].length);
    // Skip level/credit mentions like "300 level" or "16 credits".
    if (/^\s*-?\s*(?:level|credits?)\b/i.test(after)) continue;
    const alpha = m[1] ?? lastAlpha;
    lastAlpha = alpha;
    codes.push(`${alpha} ${m[2]}`);
  }
  return codes.length ? codes : null;
}

/** True when the entry's prereqs are all satisfiable from catalogCodes. */
function prereqsSatisfied(entry: IcsCourse, catalogCodes: Set<string>): boolean {
  for (const clause of prereqClauses(entry.description)) {
    if (PREREQ_SKIP.test(clause)) continue;
    const refs = clauseCourseRefs(clause, entry.code.split(' ')[0]);
    if (!refs) continue;
    const ok = OR_BETWEEN_REFS.test(clause)
      ? refs.some((c) => catalogCodes.has(c))
      : refs.every((c) => catalogCodes.has(c));
    if (!ok) return false;
  }
  return true;
}

// Codes students can actually register for: everything in this file plus the
// ICS-side generated catalog (ICS courses + pathway-related MATH/ECE).
// Imported lazily so this script still runs before sync.ts has ever run.
const catalogCodes = new Set<string>();
try {
  const icsMod = await import('../src/data/generated-ics-courses');
  for (const c of icsMod.icsCourses) catalogCodes.add(c.code);
} catch {
  console.warn('  ! generated-ics-courses.ts not found — ICS codes excluded from prereq checks');
}

let pruned = tagged;
let pass = 0;
for (;;) {
  pass++;
  const codes = new Set([...catalogCodes, ...pruned.map((e) => e.code)]);
  const next = pruned.filter((e) => prereqsSatisfied(e, codes));
  if (next.length === pruned.length) break;
  console.log(`  prereq pass ${pass}: dropped ${pruned.length - next.length} courses`);
  pruned = next;
}
if (pass > 1 || pruned.length !== tagged.length) {
  console.log(`Prereq pruning: ${tagged.length} -> ${pruned.length} sections (${pass} passes)`);
}

// ---------- write generated module ----------

mkdirSync(join(process.cwd(), 'src/data'), { recursive: true });
const generated = `// AUTO-GENERATED by courses/sync-gened.ts — do not edit.
// Source: UH Banner "UH Class Availability" API, term ${TERM_CODE}, campus ${CAMPUS_CODE},
// every subject except ${EXCLUDE_SUBJECT}.
// Regenerate with: npx tsx courses/sync-gened.ts ${TERM_CODE}
import type { IcsCourse } from './icsCourses';

export const genEdCourses: IcsCourse[] = ${JSON.stringify(pruned, null, 2)};
`;
writeFileSync(OUT_FILE, generated);
console.log(`Wrote ${pruned.length} GenEd course entries -> ${OUT_FILE}`);

// Quick GenEd coverage report: how many entries carry each attribute code.
const attrCounts = new Map<string, number>();
for (const e of pruned) {
  for (const code of e.attrCodes ?? []) attrCounts.set(code, (attrCounts.get(code) ?? 0) + 1);
}
const top = [...attrCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25);
console.log('Top attribute codes:', top.map(([c, n]) => `${c}:${n}`).join('  '));
