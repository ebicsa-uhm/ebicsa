/** One-off backfill: adds enrolled / maxEnrollment / waitlistCount to the
 *  generated course files, matching by CRN. Sources, in order of preference:
 *    1. Banner /section-counts (per subject in the files) — needs the live API
 *    2. seats objects in courses/<pathway>/catalog.json (local fallback)
 *  Sections with no data keep seatsOpen only and display "5" instead of "5/40"
 *  until the next Banner sync (courses/sync*.ts now emit these fields).
 *  Run: npx tsx scripts/enrich-seats.ts [term] */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { apiGet, scope, sleep } from '../courses/banner';
import type { CountRow } from '../courses/banner';

const TERM = process.argv[2] ?? '202730';
const CAMPUS = 'MAN';
const FILES = [
  'src/data/generated-ics-courses.ts',
  'src/data/generated-gened-courses.ts',
];

type SeatInfo = {
  enrolled?: number | null;
  maxEnrollment?: number | null;
  seatsAvailable?: number | null;
  waitlistAvailable?: number | null;
  waitlistCount?: number | null;
};
const seatsByCrn = new Map<string, SeatInfo>();

// Fallback source: pathway catalog.json files (local, always available).
for (const dir of readdirSync('courses')) {
  let catalog: { courses?: { sections?: { crn?: string; seats?: SeatInfo }[] }[] };
  try {
    catalog = JSON.parse(readFileSync(join('courses', dir, 'catalog.json'), 'utf8'));
  } catch {
    continue; // not a catalog dir (e.g. banner.ts, gened/)
  }
  for (const course of catalog.courses ?? []) {
    for (const s of course.sections ?? []) {
      if (s.crn && s.seats) seatsByCrn.set(s.crn, s.seats);
    }
  }
}
console.log(`${seatsByCrn.size} CRNs from pathway catalogs (fallback)`);

const parsed = FILES.map((file) => {
  const text = readFileSync(file, 'utf8');
  const marker = text.indexOf('IcsCourse[] = [');
  const start = marker + 'IcsCourse[] = '.length;
  const end = text.lastIndexOf(']');
  const entries: Record<string, unknown>[] = JSON.parse(text.slice(start, end + 1));
  return { file, text, start, end, entries };
});

// Preferred source: live Banner counts, one request per subject seen in the data.
const subjects = new Set<string>();
for (const { entries } of parsed) {
  for (const e of entries) {
    const subj = String(e.code ?? '').split(' ')[0];
    if (subj) subjects.add(subj);
  }
}
let apiOk = 0;
for (const subject of subjects) {
  try {
    const rows = await apiGet<CountRow[]>('/section-counts', scope(TERM, CAMPUS, subject));
    for (const r of rows) {
      if (r.crn) {
        seatsByCrn.set(r.crn, {
          enrolled: r.enrl,
          maxEnrollment: r.maxEnrl,
          seatsAvailable: r.seatsAvail,
          waitlistAvailable: r.waitAvail,
          waitlistCount: r.waitCount,
        });
      }
    }
    apiOk++;
  } catch {
    // API unavailable — catalog.json fallback still applies
    break;
  }
  await sleep(150);
}
console.log(
  apiOk > 0 ? `Banner API: ${apiOk} subjects` : 'Banner API unreachable — using catalog.json only'
);

for (const { file, text, start, end, entries } of parsed) {
  let patched = 0;
  const out = entries.map((e) => {
    const s = typeof e.crn === 'string' ? seatsByCrn.get(e.crn) : undefined;
    const next: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(e)) {
      if (k === 'seatsOpen' && s) {
        // Every seat field comes from the same snapshot, so availability and
        // enrollment never disagree (e.g. "6/34 open, 27 enrolled").
        next.seatsOpen = s.seatsAvailable ?? v;
        if (s.enrolled != null) next.enrolled = s.enrolled;
        if (s.maxEnrollment != null) next.maxEnrollment = s.maxEnrollment;
        if (next.enrolled !== undefined || next.maxEnrollment !== undefined) patched++;
        continue;
      }
      if (k === 'waitlistOpen' && s) {
        next.waitlistOpen = s.waitlistAvailable ?? v;
        if (s.waitlistCount != null) next.waitlistCount = s.waitlistCount;
        continue;
      }
      next[k] = v;
    }
    return next;
  });
  const body = out
    .map((e) => '  ' + JSON.stringify(e, null, 2).replace(/\n/g, '\n  '))
    .join(',\n');
  writeFileSync(file, text.slice(0, start + 1) + '\n' + body + '\n' + text.slice(end));
  console.log(`${file}: ${patched}/${entries.length} sections got capacity data`);
}
