/** Parsed fields of a Meeting row (see prisma/schema.prisma). */
export type MeetingData = {
  days: string;
  startMin: number | null;
  endMin: number | null;
  location: string | null;
  online: boolean;
  /** ISO date (YYYY-MM-DD) for one-time meetings like exams; null for
   *  recurring weekly patterns. */
  date?: string | null;
};

function minutes(time: string, period: string) {
  const [hour, minute] = time.split(':').map(Number);
  return (hour % 12 + (period === 'PM' ? 12 : 0)) * 60 + minute;
}

const TIMED_PART =
  /^([MTWRFSU]+)(?:\s+(\d{4}-\d{2}-\d{2}))?\s+(\d{1,2}:\d\d)\s+(AM|PM)\s+-\s+(\d{1,2}:\d\d)\s+(AM|PM),\s*(.+)$/;

/** Splits a Star GPS schedule string ("MW 9:00 AM - 10:15 AM, UHM KUY 101 +
 *  Online async") into Meeting rows. "Online sync" keeps its days and times
 *  with online = true; "Online async" becomes a meeting with null times.
 *  Weekend days (S/U) and one-time dated meetings ("W 2027-02-24 6:00 PM -
 *  7:15 PM, TBA" -> date set, still weekly days for display) are preserved.
 *  Unparsed parts like "TBA" produce no rows. */
export function parseMeetings(schedule = ''): MeetingData[] {
  return schedule.split(' + ').flatMap((part): MeetingData[] => {
    const trimmed = part.trim();
    if (trimmed === 'Online async') {
      return [{ days: '', date: null, startMin: null, endMin: null, location: null, online: true }];
    }
    const match = TIMED_PART.exec(trimmed);
    if (!match) return [];
    const [, days, date, start, startPeriod, end, endPeriod, location] = match;
    const online = location === 'Online sync';
    return [{
      days,
      date: date ?? null,
      startMin: minutes(start, startPeriod),
      endMin: minutes(end, endPeriod),
      location: online ? null : location,
      online,
    }];
  });
}
