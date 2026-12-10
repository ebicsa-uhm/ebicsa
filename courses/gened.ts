/**
 * Scrapes UH GenEd (general education) requirement courses from the same
 * public Banner "UH Class Availability" API used by courses/sync.ts.
 *
 * Run with:  npx tsx courses/gened.ts [termCode]
 *
 * - Fetches the subject list for the campus+term, then pulls /courses,
 *   /section-attrib and /course-desc for EVERY subject (not just ICS).
 * - GenEd requirements are Banner course attributes (FW, FQ, FGA..., DA/DH/DL,
 *   DS, DB/DP/DY, E/ETH, H/HAP, O/OC, W/WI, HSL...) returned by
 *   /api/section-attrib — the same endpoint that carries ordinary attributes.
 * - Writes courses/gened/<requirement-key>.json per category plus
 *   courses/gened/index.json summarizing counts.
 *
 * Caveats:
 * - ~286 subjects x 3 requests; runs a few subjects at a time. Expect a few
 *   minutes. Banner maintenance ~2-5 AM HST.
 * - Level rules (e.g. "300/400-level only") come from the course number.
 * - The HSL (Hawaiian/Second Language) attribute code isn't confirmed; the
 *   scraper also matches attribute descriptions containing "language".
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { courseNumber } from '../src/data/icsCourses';
import { beginPart, finishPart, stageFile } from './staging';
import {
  apiGet,
  scope,
  sleep,
  courseCode,
  sectionCode,
  crnOf,
  groupBy,
} from './banner';
import type {
  CourseRow,
  InstructorRow,
  CourseDescRow,
  AttribRow,
  SubjectRow,
} from './banner';

const TERM_CODE = process.argv[2] ?? '202730'; // Spring 2027
const CAMPUS_CODE = 'MAN';
const OUT_DIR = process.env.SYNC_GENED_REQ_DIR ?? join(process.cwd(), 'courses', 'gened');
const SUBJECT_CONCURRENCY = 4;
const DELAY_BETWEEN_SUBJECTS_MS = 150;

// Staged part of the published catalog — see courses/staging.ts.
beginPart('requirements');

type Requirement = {
  key: string;
  title: string;
  /** Banner attribute codes that satisfy this requirement. */
  codes: string[];
  /** Optional course-number range, e.g. [300, 499] for "300/400-level". */
  levelRange?: [number, number];
  /** Extra match on the attribute description (for codes we haven't confirmed). */
  descMatch?: RegExp;
  note?: string;
};

// UH Mānoa GenEd requirements (manoa.hawaii.edu/gened). Codes are Banner
// attribute codes; descriptions are what /api/section-attrib returns.
const REQUIREMENTS: Requirement[] = [
  {
    key: 'foundations-written-communication',
    title: 'Foundations: Written Communication (FW)',
    codes: ['FW'],
    note: '3 credits',
  },
  {
    key: 'foundations-quantitative-reasoning',
    title: 'Foundations: Quantitative Reasoning (FQ; FS replaced Fall 2018)',
    codes: ['FQ', 'FS'],
    note: '3 credits',
  },
  {
    key: 'foundations-global-multicultural',
    title: 'Foundations: Global & Multicultural Perspectives (FGA/FGB/FGC)',
    codes: ['FGA', 'FGB', 'FGC'],
    note: '6 credits from two different categories',
  },
  {
    key: 'diversification-arts-humanities-literatures',
    title: 'Diversification: Arts, Humanities & Literatures (DA/DH/DL)',
    codes: ['DA', 'DH', 'DL'],
    note: '6 credits from 2 categories',
  },
  {
    key: 'diversification-social-sciences',
    title: 'Diversification: Social Sciences (DS)',
    codes: ['DS'],
    note: '6 credits from 2 different departments',
  },
  {
    key: 'diversification-natural-sciences',
    title: 'Diversification: Natural Sciences (DB/DP/DY)',
    codes: ['DB', 'DP', 'DY'],
    note: 'DB 3cr + DP 3cr + DY lab 1cr',
  },
  {
    key: 'focus-ethical-issues',
    title: 'Focus: Contemporary Ethical Issues (E/ETH)',
    codes: ['E', 'ETH'],
    levelRange: [300, 499],
    note: '1 course, 300- or 400-level',
  },
  {
    key: 'focus-hawaiian-asian-pacific',
    title: 'Focus: Hawaiian, Asian & Pacific Issues (H/HAP)',
    codes: ['H', 'HAP'],
    note: '1 course, any level',
  },
  {
    key: 'focus-oral-communication',
    title: 'Focus: Oral Communication (O/OC)',
    codes: ['O', 'OC'],
    levelRange: [300, 499],
    note: '1 course, 300- or 400-level',
  },
  {
    key: 'focus-writing-intensive',
    title: 'Focus: Writing Intensive (W/WI)',
    codes: ['W', 'WI'],
    note: '5 courses, at least two at 300/400-level',
  },
  {
    key: 'hawaiian-second-language',
    title: 'Hawaiian or Second Language',
    codes: ['HSL'],
    descMatch: /language/i,
    note: 'competence at the 202 level',
  },
];

// ---------- fetch ----------

console.log(`Fetching subject list for ${CAMPUS_CODE}, term ${TERM_CODE}...`);
const subjects = await apiGet<SubjectRow[]>('/subjects', scope(TERM_CODE, CAMPUS_CODE));
const subjectCodes = [
  ...new Set(
    subjects
      .filter((s) => s.ssbsectCampCode === CAMPUS_CODE && s.stvsubjCode)
      .map((s) => s.stvsubjCode as string),
  ),
].sort();
console.log(`${subjectCodes.length} subjects to scan.`);

type CourseEntry = {
  code: string;
  title: string;
  credits: string;
  description: string;
  /** Union of attribute codes seen on ANY section — display summary only.
   *  Requirement matching must use the per-section attribs below. */
  attributes: Map<string, string>; // attrCode -> desc
  sections: Map<string, {
    row: CourseRow;
    instructor: string;
    attribs: Map<string, string>; // attrCode -> desc, for THIS crn only
  }>;
};

// course code -> accumulated data
const courses = new Map<string, CourseEntry>();

const seenAttrCodes = new Set<string>();

async function scanSubject(subjectCode: string) {
  const p = scope(TERM_CODE, CAMPUS_CODE, subjectCode);
  const [rows, attribRows, descRows, instructorRows] = await Promise.all([
    apiGet<CourseRow[]>('/courses', p),
    apiGet<AttribRow[]>('/section-attrib', p),
    apiGet<CourseDescRow[]>('/course-desc', p),
    apiGet<InstructorRow[]>('/base-section', p),
  ]);

  const attribsByCrn = groupBy(attribRows, (a) => crnOf(a));
  const instructorByCrn = new Map(
    instructorRows.map((i) => [
      crnOf(i),
      [i.spridenFirstName, i.spridenLastName].filter(Boolean).join(' '),
    ]),
  );
  const descByCode = new Map(
    descRows.map((d) => [courseCode(d), (d.textNarrative ?? '').trim()]),
  );

  for (const row of rows) {
    const code = sectionCode(row);
    const crn = String(row.ssbsectCrn1 ?? '');
    if (!code || !crn) continue;

    let entry = courses.get(code);
    if (!entry) {
      entry = {
        code,
        title: row.title ?? code,
        credits: String(row.creditHrLow ?? row.billHrLow ?? ''),
        description: descByCode.get(code) ?? '',
        attributes: new Map(),
        sections: new Map(),
      };
      courses.set(code, entry);
    }

    // Attributes are per-section (CRN): a WI tag on one section says nothing
    // about its siblings, so keep them on the section record.
    const sectionAttribs = attribsByCrn.get(crn) ?? [];
    const sectionAttrMap = new Map<string, string>();
    for (const a of sectionAttribs) {
      const attrCode = a.attrCode ?? a.code ?? '';
      if (attrCode) {
        sectionAttrMap.set(attrCode, a.desc ?? '');
        entry.attributes.set(attrCode, a.desc ?? '');
        seenAttrCodes.add(attrCode);
      }
    }

    if (!entry.sections.has(crn)) {
      entry.sections.set(crn, {
        row,
        instructor: instructorByCrn.get(crn) ?? '',
        attribs: sectionAttrMap,
      });
    }
  }
}

// bounded-concurrency subject scan; failures are collected so an incomplete
// snapshot aborts before any requirement JSON is overwritten.
const failedSubjects: string[] = [];
let idx = 0;
async function worker() {
  while (idx < subjectCodes.length) {
    const code = subjectCodes[idx++];
    try {
      await scanSubject(code);
    } catch (err) {
      failedSubjects.push(code);
      console.warn(`  ! ${code}: ${(err as Error).message}`);
    }
    await sleep(DELAY_BETWEEN_SUBJECTS_MS);
  }
}
await Promise.all(Array.from({ length: SUBJECT_CONCURRENCY }, worker));

if (failedSubjects.length > 0) {
  console.error(
    `\nABORTED: incomplete snapshot — ${failedSubjects.length} subject(s) failed ` +
      `(${failedSubjects.join(', ')}). Existing GenEd exports left untouched.`,
  );
  process.exit(1);
}

console.log(`Scanned ${courses.size} unique courses across ${subjectCodes.length} subjects.`);

// ---------- classify into requirements ----------

function matches(req: Requirement, attrCode: string, attrDesc: string, level: number) {
  if (req.levelRange && (level < req.levelRange[0] || level > req.levelRange[1])) {
    return false;
  }
  if (req.codes.includes(attrCode)) return true;
  return !!req.descMatch && req.descMatch.test(attrDesc);
}

type RequirementHit = {
  course: CourseEntry;
  via: [string, string];
  /** CRNs of the sections that actually carry the matched attribute. */
  crns: string[];
};
const byRequirement = new Map<string, RequirementHit[]>(
  REQUIREMENTS.map((r) => [r.key, []]),
);

for (const course of courses.values()) {
  const level = courseNumber(course.code);
  for (const req of REQUIREMENTS) {
    // Match per section: only CRNs whose own Banner attributes satisfy the
    // requirement count — a sibling section's tag doesn't transfer.
    const matching = [...course.sections.entries()].flatMap(([crn, s]) => {
      const hit = [...s.attribs.entries()].find(([code, desc]) =>
        matches(req, code, desc, level),
      );
      return hit ? [{ crn, via: hit as [string, string] }] : [];
    });
    if (matching.length) {
      byRequirement.get(req.key)!.push({
        course,
        via: matching[0].via,
        crns: matching.map((m) => m.crn),
      });
    }
  }
}

// ---------- write output ----------

mkdirSync(OUT_DIR, { recursive: true });

const SYNCED_AT = new Date().toISOString();
const stagedFiles: string[] = [];
const index: Record<string, { title: string; note?: string; count: number }> = {};

for (const req of REQUIREMENTS) {
  const hits = (byRequirement.get(req.key) ?? []).sort((a, b) =>
    a.course.code.localeCompare(b.course.code),
  );

  const out = hits.map(({ course, via, crns }) => ({
    code: course.code,
    title: course.title,
    credits: course.credits,
    level: courseNumber(course.code),
    description: course.description || null,
    matchedAttribute: { code: via[0], desc: via[1] || null },
    attributes: [...course.attributes.entries()].map(([code, desc]) => ({
      code,
      desc: desc || null,
    })),
    // Only sections whose own attributes satisfy this requirement — a
    // sibling CRN's tag must not imply this section qualifies.
    sections: crns.map((crn) => {
      const s = course.sections.get(crn)!;
      return {
        crn,
        number: s.row.ssbsectSeqNumb1 ?? '',
        instructor: s.instructor || null,
        attributes: [...s.attribs.entries()].map(([code, desc]) => ({
          code,
          desc: desc || null,
        })),
      };
    }),
  }));

  stagedFiles.push(stageFile(
    join(OUT_DIR, `${req.key}.json`),
    `${JSON.stringify(
      {
        requirement: { key: req.key, title: req.title, note: req.note ?? null },
        term: { code: TERM_CODE, campus: CAMPUS_CODE },
        syncedAt: SYNCED_AT,
        courses: out,
      },
      null,
      2,
    )}\n`,
  ));

  index[req.key] = { title: req.title, note: req.note, count: out.length };
  console.log(`${req.key}: ${out.length} courses`);
}

stagedFiles.push(stageFile(
  join(OUT_DIR, 'index.json'),
  `${JSON.stringify(
    {
      term: { code: TERM_CODE, campus: CAMPUS_CODE },
      syncedAt: SYNCED_AT,
      subjectsScanned: subjectCodes.length,
      coursesScanned: courses.size,
      requirements: index,
    },
    null,
    2,
  )}\n`,
));
finishPart({
  part: 'requirements',
  term: TERM_CODE,
  syncedAt: SYNCED_AT,
  rows: Object.values(index).reduce((n, r) => n + r.count, 0),
  files: stagedFiles,
});

// attribute codes seen that look GenEd-ish but aren't in our map — for review
const KNOWN = new Set(REQUIREMENTS.flatMap((r) => r.codes));
const unknownGenEd = [...seenAttrCodes].filter(
  (c) => !KNOWN.has(c) && /^[A-Z]{1,4}\d?$/.test(c) && !['NI', 'IDAP', 'TXT0'].includes(c),
);
console.log(
  `\nStaged -> ${OUT_DIR}/*.json.next (run courses/publish.ts to promote)\n` +
    `Unmapped attribute codes seen (review if GenEd): ${unknownGenEd.join(', ') || 'none'}`,
);
