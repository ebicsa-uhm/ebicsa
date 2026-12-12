import { describe, expect, it } from 'vitest';
import type { SavedSchedule } from '@/lib/db/schedules';
import { getScheduleStats } from '../src/app/my-schedules/compare-stats';

const meeting = (days: string, startMin: number | null, endMin: number | null, online = false) => (
  { id: 0, days, startMin, endMin, online, location: '', date: null }
);
const section = (...meetings: ReturnType<typeof meeting>[]) => ({ crn: '1', number: '001', course: { code: 'ICS 111', title: '', credits: '3' }, meetings });

describe('getScheduleStats', () => {
  it('summarizes days, times, gaps and format', () => {
    const schedule = { sections: [
      section(meeting('MW', 9 * 60, 10 * 60)),
      section(meeting('M', 13 * 60, 14 * 60 + 15)),
      section(meeting('F', 18 * 60, 19 * 60, true)),
      section(meeting('', null, null, true)),
    ] } as unknown as SavedSchedule;

    expect(getScheduleStats(schedule)).toEqual({
      campusDays: 2, // Fri is online only
      firstStart: 9 * 60,
      lastEnd: 19 * 60,
      weeklyMinutes: 60 * 2 + 75 + 60,
      longestGap: 3 * 60, // Mon 10:00 to 1:00
      inPerson: 2,
      online: 2,
    });
  });

  it('handles a schedule with no timed meetings', () => {
    const stats = getScheduleStats({ sections: [section(meeting('', null, null))] } as unknown as SavedSchedule);
    expect(stats).toMatchObject({ campusDays: 0, firstStart: null, lastEnd: null, weeklyMinutes: 0, longestGap: 0, inPerson: 1, online: 0 });
  });
});
