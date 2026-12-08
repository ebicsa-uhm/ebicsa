/**
 * Shared client for the public "UH Class Availability" JSON API that backs
 * STAR GPS / Lamakū (https://www.sis.hawaii.edu:9350/crseavail/api).
 *
 * The API is unauthenticated but rejects non-browser TLS fingerprints
 * (curl fails; Node fetch works). Requests are plain GETs — no HTML scraping.
 */

import type { Participation } from '../src/data/icsCourses';

// BANNER_API_BASE exists so tests can point the client at a fixture server.
export const BASE_URL =
  process.env.BANNER_API_BASE ?? 'https://www.sis.hawaii.edu:9350/crseavail/api';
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
  mtypCode?: string;
  /** YYYY-MM-DD. When startDate === endDate the meeting is a one-time
   *  session (exam, review, field trip) rather than a weekly pattern. */
  startDate?: string;
  endDate?: string;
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
  ['satDay', 'S'],
  ['sunDay', 'U'],
];

export function meetingDays(row: MeetingRow): string {
  return DAY_FIELDS.filter(([k]) => row[k]).map(([, letter]) => letter).join('');
}

/** Banner marks online meetings with bldgCode 'ONLINE' (room SYNC = timed,
 *  ASYNC = no scheduled times). */
export function isOnlineMeeting(row: MeetingRow): boolean {
  return row.bldgCode === 'ONLINE';
}

/** A meeting whose start and end dates are the same day is a one-time
 *  session (e.g. MATH 241's dated exams), not a recurring weekly pattern. */
export function isDatedMeeting(row: MeetingRow): boolean {
  return !!row.startDate && row.startDate === row.endDate;
}

/** True when the row has a usable weekly pattern: day letters plus both
 *  start and end times. */
function isTimedMeeting(row: MeetingRow): boolean {
  return !!meetingDays(row) && !!row.beginTime && !!row.endTime;
}

export function meetingLocation(row: MeetingRow): string | null {
  if (row.bldgCode === 'ONLINE') return 'Online sync';
  if (row.bldgCode === 'TBA' || row.roomCode === 'TBA') return 'TBA';
  if (!row.bldgCode && !row.roomCode) return null;
  return `UHM ${[row.bldgCode, row.roomCode].filter(Boolean).join(' ')}`.trim();
}

/** One meeting row -> schedule-string part (the format parseMeetings
 *  expects). Untimed online rows become 'Online async'; untimed non-online
 *  rows produce nothing. Dated (single-day) meetings keep their date:
 *  "W 2027-02-24 6:00 PM - 7:15 PM, TBA". Weekend days (S/U) are preserved. */
export function meetingScheduleString(row: MeetingRow): string {
  if (!isTimedMeeting(row)) {
    return isOnlineMeeting(row) ? 'Online async' : '';
  }
  const days = meetingDays(row);
  const start = formatTime(row.beginTime);
  const end = formatTime(row.endTime);
  const location = meetingLocation(row);
  const date = isDatedMeeting(row) ? ` ${row.startDate}` : '';
  return `${days}${date} ${start} - ${end}, ${location ?? 'TBA'}`;
}

/** Derives the delivery format for a section from its Banner meeting rows:
 *  - 'In-Person': only timed on-site meetings
 *  - 'Hybrid': on-site meetings plus online or async components
 *  - 'Online': only timed online (synchronous) meetings
 *  - 'Online Async': only asynchronous online meetings
 *  - 'TBA': no usable meeting information at all */
export function deriveParticipation(meetings: MeetingRow[]): Participation {
  if (meetings.length === 0) return 'TBA';
  const timed = meetings.filter(isTimedMeeting);
  const onsiteTimed = timed.filter((m) => !isOnlineMeeting(m));
  const onlineTimed = timed.filter(isOnlineMeeting);
  const asyncOnly = meetings.filter((m) => isOnlineMeeting(m) && !isTimedMeeting(m));
  if (onsiteTimed.length > 0) {
    return onlineTimed.length > 0 || asyncOnly.length > 0 ? 'Hybrid' : 'In-Person';
  }
  if (onlineTimed.length > 0) return 'Online';
  if (asyncOnly.length > 0) return 'Online Async';
  return 'TBA';
}

/** Extracts the "Pre:" / "Prereq:" clause from free-text Banner course
 *  descriptions, e.g. "Pre: ICS 311 (C) and ICS 314 (C)" -> the clause text.
 *  Returns undefined when the description carries no prerequisite info —
 *  callers should treat that as unknown, not "none". */
export function extractPrereqs(
  text: string | undefined,
  subject?: string,
): string | undefined {
  if (!text) return undefined;
  const match = /pre[\s-]?(?:requisite)?s?\s*:\s*([^\n.]+)/i.exec(text);
  let clause: string | undefined = match?.[1]?.replace(/\s+/g, ' ').trim();
  if (!clause) return undefined;
  // Banner writes bare numbers inside "Pre:" clauses when they mean a course
  // in the same alpha ("Pre: 323 and 409" under ACC 418). Expand them so the
  // display reads "ACC 323 and ACC 409" instead of ambiguous bare numbers.
  // Level ranges ("100- or 200-level POLS course") are NOT course numbers —
  // "NNN-level" and "NNN- or" are left as written so ambiguous wording
  // survives. Course-number ranges ("MUS 121-126") still expand.
  if (subject) {
    const expand = (clauseText: string) =>
      clauseText.replace(
        /(^|[\s,;(])(\d{3}[A-Z]?)\b(?!-(?:level|\s))/g,
        (match, lead: string, num: string, offset: number) => {
          // Skip numbers already part of an explicit alpha code — i.e. an
          // uppercase alpha token immediately before them in the clause.
          const before = clauseText.slice(0, offset + lead.length).trimEnd();
          if (/[A-Z]{2,5}$/.test(before)) return match;
          return `${lead}${subject} ${num}`;
        },
      );
    clause = expand(clause);
  }
  return clause;
}

/** Language-style course sequences often ship a bare "Continuation of 101."
 *  with no topical content. When the remainder after that sentence (minus
 *  Pre: clauses and attribute codes) is thin, inherit the referenced
 *  course's description so the browser shows real context — e.g. CHN 102
 *  borrows CHN 101's "Listening, speaking, reading, writing, grammar...".
 *  Returns the description unchanged when it already has enough content or
 *  the referenced course isn't in the catalog. */
export function inheritContinuationDescription(
  description: string | undefined,
  code: string,
  descByCode: ReadonlyMap<string, string>,
  depth = 0,
): string | undefined {
  if (!description || depth > 2) return description;
  const match =
    /^continuation of\s+(?:[A-Z]{2,5}\s+)?(\d{3,4}[A-Z]?)\.\s*(.*)$/i.exec(description);
  if (!match) return description;
  const [, refNum, rest] = match;
  const topical = rest
    .replace(/\bpre(?:requisite)?s?:[^.]*\.?/i, '')
    .replace(/(?:[.\s]+[A-Z]{2,5})+$/, '')
    .trim();
  if (topical.length >= 60) return description;

  const subject = code.split(' ')[0];
  const refCode = `${subject} ${refNum}`;
  const refDesc = descByCode.get(refCode);
  if (!refDesc || refDesc === description) return description;
  const inherited = inheritContinuationDescription(refDesc, refCode, descByCode, depth + 1);
  const cleaned = (inherited ?? '')
    // Drop any "Continuation of ..." sentence the recursive resolution
    // added — the outer sentence already names the direct predecessor.
    .replace(/^continuation of\s+[^.]*\.\s*/i, '')
    .replace(/\bpre(?:requisite)?s?:[^.]*\.?/i, '')
    .replace(/(?:[.\s]+[A-Z]{2,5})+$/, '')
    .replace(/\s+/g, ' ')
    .replace(/[.\s]+$/, '')
    .trim();
  if (!cleaned) return description;
  return `Continuation of ${refCode}. ${cleaned}.`;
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
