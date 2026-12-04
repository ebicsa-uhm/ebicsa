/**
 * Shared client for the public "UH Class Availability" JSON API that backs
 * STAR GPS / Lamakū (https://www.sis.hawaii.edu:9350/crseavail/api).
 *
 * The API is unauthenticated but rejects non-browser TLS fingerprints
 * (curl fails; Node fetch works). Requests are plain GETs — no HTML scraping.
 */

export const BASE_URL = 'https://www.sis.hawaii.edu:9350/crseavail/api';
export const HEADERS = { 'X-Recaptcha-Token': '' };

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function apiGet<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = `${BASE_URL}${path}?${new URLSearchParams(params)}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (err) {
      if (attempt === 3) throw err;
      await sleep(1000 * attempt);
    }
  }
  throw new Error('unreachable');
}

export function scope(termCode: string, campusCode: string, subjectCode?: string) {
  return {
    termCode,
    campusCode,
    ...(subjectCode ? { subjectCode } : {}),
  };
}

// ---------- Banner row shapes (only the fields we use) ----------

export type CourseRow = {
  ssbsectCrn1?: string;
  ssbsectSeqNumb1?: string;
  ssbsectSubjCode1?: string;
  ssbsectCrseNumb1?: string;
  subjCode?: string;
  crseNumb?: string;
  title?: string;
  creditHrLow?: number;
  billHrLow?: number;
  cstaCode?: string;
  sstsCode?: string;
};

export type MeetingRow = {
  crn?: string;
  ssbsectCrn?: string;
  monDay?: string;
  tueDay?: string;
  wedDay?: string;
  thuDay?: string;
  friDay?: string;
  satDay?: string;
  sunDay?: string;
  beginTime?: string;
  endTime?: string;
  bldgCode?: string;
  roomCode?: string;
  schdCode?: string;
};

export type CountRow = {
  crn?: string;
  enrl?: number;
  maxEnrl?: number;
  seatsAvail?: number;
  waitAvail?: number;
  waitCount?: number;
};

export type InstructorRow = {
  ssbsectCrn?: string;
  crn?: string;
  spridenFirstName?: string;
  spridenLastName?: string;
};

export type DescRow = {
  ssbsectCrn1?: string;
  crn?: string;
  seqno?: number;
  text?: string;
};

export type CourseDescRow = {
  subjCode?: string;
  crseNumb?: string;
  textNarrative?: string;
};

export type GradingRow = {
  ssbsectCrn1?: string;
  crn?: string;
  gmodCode?: string;
  desc?: string;
};

export type AttribRow = {
  ssbsectCrn?: string;
  crn?: string;
  attrCode?: string;
  code?: string;
  desc?: string;
};

export type SubjectRow = {
  stvsubjCode?: string;
  stvsubjDesc?: string;
  stvtermCode?: string;
  stvtermDesc?: string;
  ssbsectCampCode?: string;
};

// ---------- helpers ----------

/** "ICS 1110" -> "ICS 111" (Banner pads course numbers to 5 chars with a rev digit). */
export function courseCode(row: { subjCode?: string; crseNumb?: string }): string {
  const num = (row.crseNumb ?? '').replace(/0$/, '');
  return `${row.subjCode ?? ''} ${num}`.trim();
}

export function sectionCode(row: CourseRow): string {
  return courseCode({
    subjCode: row.ssbsectSubjCode1 ?? row.subjCode,
    crseNumb: row.ssbsectCrseNumb1 ?? row.crseNumb,
  });
}

export function crnOf(row: Record<string, unknown>): string {
  return String(row.ssbsectCrn ?? row.ssbsectCrn1 ?? row.crn ?? '');
}

export function toMinutes(hhmm?: string): number | null {
  if (!hhmm || hhmm.length < 3) return null;
  const h = Number(hhmm.slice(0, -2));
  const m = Number(hhmm.slice(-2));
  return h * 60 + m;
}

/** "1030" -> "10:30 AM" (matches the schedule-string format parseMeetings expects). */
export function formatTime(hhmm?: string): string {
  const mins = toMinutes(hhmm);
  if (mins === null) return '';
  const h24 = Math.floor(mins / 60) % 24;
  const mm = String(mins % 60).padStart(2, '0');
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${period}`;
}

const DAY_FIELDS: Array<[keyof MeetingRow, string]> = [
  ['monDay', 'M'],
  ['tueDay', 'T'],
  ['wedDay', 'W'],
  ['thuDay', 'R'],
  ['friDay', 'F'],
  // parseMeetings only understands MTWRF; Sat/Sun meetings are dropped downstream
  ['satDay', 'S'],
  ['sunDay', 'U'],
];

export function meetingDays(row: MeetingRow): string {
  return DAY_FIELDS.filter(([k]) => row[k]).map(([, letter]) => letter).join('');
}

export function meetingLocation(row: MeetingRow): string | null {
  if (!row.bldgCode && !row.roomCode) return null;
  return `UHM ${[row.bldgCode, row.roomCode].filter(Boolean).join(' ')}`.trim();
}

/** One meeting row -> "MW 10:30 AM - 11:45 AM, UHM POST 318A" (parseMeetings format). */
export function meetingToString(row: MeetingRow): string {
  const days = meetingDays(row);
  const start = formatTime(row.beginTime);
  const end = formatTime(row.endTime);
  const location = meetingLocation(row);
  if (!days || !start || !end) return '';
  return `${days} ${start} - ${end}, ${location ?? 'TBA'}`;
}

/** One meeting row -> "MW 10:30 AM - 11:45 AM, UHM POST 318A" — the schedule
 *  string format parseMeetings expects. Days limited to MTWRF because
 *  parseMeetings' regex only understands those letters. */
export function meetingScheduleString(row: MeetingRow): string {
  const days = meetingDays(row).replace(/[SU]/g, '');
  const start = formatTime(row.beginTime);
  const end = formatTime(row.endTime);
  const location = meetingLocation(row);
  if (!days || !start || !end) return '';
  return `${days} ${start} - ${end}, ${location ?? 'TBA'}`;
}

/**
 * Cleans raw Banner section-note text: converts <br> markup to newlines,
 * decodes HTML entities, and strips the leading sigil characters Banner
 * prefixes each note line with (* ! % $ + @ # & ? ~ ^). Section notes carry
 * real course info (placement tests, streaming details) so callers merge the
 * result into the course description rather than rendering it separately.
 */
export function cleanBannerText(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .split('\n')
    .map((line) => line.replace(/^[\s*%!$+@#&?~^]+/, '').trim())
    .filter(Boolean)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    map.set(k, [...(map.get(k) ?? []), row]);
  }
  return map;
}
