import type { SavedSchedule } from '@/lib/db/schedules';

export type ScheduleStats = {
  campusDays: number;
  firstStart: number | null;
  lastEnd: number | null;
  weeklyMinutes: number;
  longestGap: number;
  inPerson: number;
  online: number;
};

// The at-a-glance numbers shown above each calendar in Compare schedules.
export function getScheduleStats(schedule: SavedSchedule): ScheduleStats {
  const timed = schedule.sections.flatMap(({ meetings }) => meetings.flatMap(({ days, startMin, endMin, online }) => (
    startMin !== null && endMin !== null && endMin > startMin ? [{ days: [...days], startMin, endMin, online }] : []
  )));
  let longestGap = 0;
  for (const day of new Set(timed.flatMap(({ days }) => days))) {
    const onDay = timed.filter(({ days }) => days.includes(day)).sort((a, b) => a.startMin - b.startMin);
    let latestEnd = onDay[0].endMin;
    for (const meeting of onDay.slice(1)) {
      longestGap = Math.max(longestGap, meeting.startMin - latestEnd);
      latestEnd = Math.max(latestEnd, meeting.endMin);
    }
  }
  const online = schedule.sections.filter(({ meetings }) => meetings.length > 0 && meetings.every((meeting) => meeting.online)).length;
  return {
    campusDays: new Set(timed.filter(({ online: remote }) => !remote).flatMap(({ days }) => days)).size,
    firstStart: timed.length ? Math.min(...timed.map(({ startMin }) => startMin)) : null,
    lastEnd: timed.length ? Math.max(...timed.map(({ endMin }) => endMin)) : null,
    weeklyMinutes: timed.reduce((sum, { days, startMin, endMin }) => sum + (endMin - startMin) * days.length, 0),
    longestGap,
    inPerson: schedule.sections.length - online,
    online,
  };
}
