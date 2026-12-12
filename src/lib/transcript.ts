// Issue 38: checks the course rows Gemini read from a STAR transcript, BEFORE anything is shown or saved.
// Gemini only READS the PDF; every decision about what counts as completed is made here, in plain code we control.
// No database or server-only imports, so both the /api/transcript route AND the profile page (formatTerm) can use this file.
import { normalizeCourseCode } from '@/lib/course-code'; // same cleanup rule as the profile checklist ("ics211" -> "ICS 211")

// one row we will save: grade is always a passing grade, term is our "fall-2025" format (or null if the transcript's term was unreadable)
export type TranscriptRow = { courseCode: string; grade: string; term: string | null };
// one row we will NOT save, plus a reason the student can read in the preview table
export type SkippedRow = { courseCode: string; grade: string; term: string | null; reason: string };
// what the route sends back to the browser for the preview table
export type TranscriptPreview = { imported: TranscriptRow[]; skipped: SkippedRow[] };

const MAX_ROWS = 200; // far more than any real transcript; stops a weird PDF from producing thousands of rows

// grades that mean "completed" (from the issue: A+ to D-, and CR = credit)
export const GRADE_OPTIONS: readonly string[] = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'CR'];
const PASSING_GRADES = new Set(GRADE_OPTIONS);
// grades that mean "NOT completed", with the reason shown in the preview. Record<string, string> = an object with string keys and string values
const NOT_COMPLETED: Record<string, string> = {
  F: 'Not passed (F)',
  NC: 'No credit (NC)',
  W: 'Withdrew (W)',
  I: 'Incomplete (I)',
};
// how a course that's still in progress can look: no grade yet, "IP", "NG" (no grade), or "***" (what STAR prints).
// ("***" also becomes "" after cleanGrade strips trailing asterisks; it's listed here too so the rule is easy to see)
const IN_PROGRESS = new Set(['', 'IP', 'NG', '***']);

// tidies a grade before we look it up: "a-" -> "A-", and trailing asterisks are removed, because STAR marks COVID grade
// changes with one ("CR*" -> "CR"). For "***" (in progress) that leaves "", which is in IN_PROGRESS above
const cleanGrade = (raw: string): string => raw.trim().toUpperCase().replace(/\*+$/, '').slice(0, 5); // \*+$ = one or more * at the end

const SEASONS = ['spring', 'summer', 'fall']; // in calendar order, so the index can be used to sort terms within a year

// turns a transcript term into our format: "Fall 2025", "Fall Semester 2025", "2025 Fall", "fall-2025" -> "fall-2025".
// Returns null when it can't tell (the row is still imported, just without a term)
export const toTermKey = (text: unknown): string | null => {
  if (typeof text !== 'string') return null;
  // \D{0,12} = up to 12 non-digit characters in between, e.g. " Semester " or "-". The second pattern handles "2025 Fall"
  const seasonFirst = /\b(spring|summer|fall)\b\D{0,12}(\d{4})/i.exec(text);
  const yearFirst = /(\d{4})\D{0,12}\b(spring|summer|fall)\b/i.exec(text);
  const season = seasonFirst?.[1] ?? yearFirst?.[2];                   // ?.[1] = "group 1, if there was a match"
  const year = Number(seasonFirst?.[2] ?? yearFirst?.[1]);             // Number(undefined) is NaN, which fails the check below
  if (!season || !(year >= 1950 && year <= 2100)) return null;         // no season, or a year that can't be a school term
  return `${season.toLowerCase()}-${year}`;
};

// a number for sorting terms: fall-2025 (20252) is newer than spring-2025 (20250). Unknown terms count as the oldest
const termRank = (termKey: string | null): number => {
  if (!termKey) return -1;
  const [season, year] = termKey.split('-');                           // "fall-2025" -> ["fall", "2025"]
  return Number(year) * 10 + SEASONS.indexOf(season);
};

// "fall-2025" -> "Fall 2025" for the preview table and the checklist. Empty string when there's no term
export const formatTerm = (termKey: string | null): string => {
  if (!termKey) return '';
  const [season, year] = termKey.split('-');
  return `${season.charAt(0).toUpperCase()}${season.slice(1)} ${year}`; // capitalize the first letter
};

// reads one field as text. The data came from Gemini (or the browser), so we never assume its type
const textField = (row: object, key: string): string => {
  const value = (row as Record<string, unknown>)[key];                 // `as` = "treat it as an object with any keys" so we can look one up
  return typeof value === 'string' ? value.trim() : '';
};

// the main check: raw rows in, { imported, skipped } out. Used by the route (Gemini's rows) AND by the save action (the preview rows)
export const checkTranscriptRows = (raw: unknown): TranscriptPreview => {
  const skipped: SkippedRow[] = [];
  const passing: TranscriptRow[] = [];
  if (!Array.isArray(raw)) return { imported: [], skipped };           // not even a list: nothing to import

  for (const row of raw.slice(0, MAX_ROWS)) {
    if (typeof row !== 'object' || row === null) continue;             // ignore anything that isn't a row object

    const rawCode = textField(row, 'courseCode');
    const grade = cleanGrade(textField(row, 'grade'));
    const term = toTermKey(textField(row, 'term'));
    const courseCode = normalizeCourseCode(rawCode);

    if (!courseCode) {
      // keep the original text (shortened) so the student can see what we couldn't read
      skipped.push({ courseCode: rawCode.slice(0, 20) || '(blank)', grade, term, reason: 'Not a course code' });
    } else if (PASSING_GRADES.has(grade)) {
      passing.push({ courseCode, grade, term });
    } else if (IN_PROGRESS.has(grade)) {
      skipped.push({ courseCode, grade, term, reason: 'In progress (no final grade yet)' });
    } else {
      skipped.push({ courseCode, grade, term, reason: NOT_COMPLETED[grade] ?? `Grade "${grade}" isn't one we count as completed` });
    }
  }

  // a course taken twice: keep the most recent PASSING attempt (failed attempts were already skipped above)
  const best = new Map<string, TranscriptRow>();                       // courseCode -> the attempt we keep
  for (const row of passing) {
    const current = best.get(row.courseCode);
    if (!current) {
      best.set(row.courseCode, row);                                   // first passing attempt we've seen for this course
      continue;                                                        // continue = skip to the next loop item
    }
    const rowIsNewer = termRank(row.term) > termRank(current.term);
    const [newer, older] = rowIsNewer ? [row, current] : [current, row]; // array destructuring: name both items at once
    best.set(row.courseCode, newer);
    skipped.push({ ...older, reason: `Older attempt (kept ${formatTerm(newer.term) || 'the other one'})` }); // ...older copies its fields
  }

  const byCode = (a: { courseCode: string }, b: { courseCode: string }) => a.courseCode.localeCompare(b.courseCode); // A-Z sort helper
  return { imported: [...best.values()].sort(byCode), skipped: skipped.sort(byCode) };
};
