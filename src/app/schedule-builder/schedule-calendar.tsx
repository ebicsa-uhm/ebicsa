import type { CSSProperties } from 'react';
import { formatScheduleTime as timeLabel } from './schedule-presentation';
import styles from './manual/manual-builder.module.css';

const days = [
  ['M', 'Mon'], ['T', 'Tue'], ['W', 'Wed'], ['R', 'Thu'], ['F', 'Fri'], ['S', 'Sat'], ['U', 'Sun'],
] as const;

export type CalendarMeeting = { code: string; days: string | string[]; startMin: number; endMin: number };

// The weekly grid shared by Manual Builder and My Schedules. `range` (minutes) lets two calendars line up side by side.
export default function ScheduleCalendar({ meetings, color, range, emphasis }: {
  meetings: CalendarMeeting[];
  color: (code: string) => CSSProperties | undefined;
  range?: { start: number; end: number };
  // Compare schedules: dim or spotlight a course's blocks.
  emphasis?: (code: string) => 'dim' | 'focus' | 'leaving' | undefined;
}) {
  const has = (meeting: CalendarMeeting, day: string) => [...meeting.days].includes(day);
  const visibleDays = days.filter(([day], index) => index < 5 || meetings.some((meeting) => has(meeting, day)));
  const start = Math.floor(Math.min(range?.start ?? 8 * 60, 8 * 60, ...meetings.map((meeting) => meeting.startMin)) / 60);
  const end = Math.ceil(Math.max(range?.end ?? 17 * 60, 17 * 60, ...meetings.map((meeting) => meeting.endMin)) / 60);
  const duration = (end - start) * 60;
  const hours = Array.from({ length: end - start }, (_, index) => start + index);

  return (
    <div className={styles.calendarScroll}>
      <div className={styles.calendar} role="group" aria-label="Recurring weekly meetings"
        style={{ gridTemplateColumns: `4rem repeat(${visibleDays.length}, minmax(0, 1fr))` }}>
        <div>
          <div className={styles.day}>Time</div>
          {hours.map((hour) => <div className={styles.hour} key={hour}>{timeLabel(hour * 60)}</div>)}
        </div>
        {visibleDays.map(([day, name]) => (
          <div key={day}>
            <div className={styles.day}>{name}</div>
            <div className={styles.dayBody} style={{ '--hours': hours.length } as CSSProperties}>
              {/* A section can list the same meeting twice (e.g. a TBA room); identical blocks would stack exactly, so draw one. */}
              {meetings.filter((meeting, index) => has(meeting, day) && index === meetings.findIndex((other) => has(other, day)
                && other.code === meeting.code && other.startMin === meeting.startMin && other.endMin === meeting.endMin)).map((meeting) => (
                <div key={`${meeting.code}-${meeting.startMin}-${meeting.endMin}`} className={styles.block} data-emphasis={emphasis?.(meeting.code)}
                  style={{ ...color(meeting.code), top: `${(meeting.startMin - start * 60) / duration * 100}%`, height: `${(meeting.endMin - meeting.startMin) / duration * 100}%` }}
                  aria-label={`${meeting.code}, ${name}, ${timeLabel(meeting.startMin)} to ${timeLabel(meeting.endMin)}`}>
                  <strong>{meeting.code}</strong>
                  <span>{timeLabel(meeting.startMin)}–{timeLabel(meeting.endMin)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
