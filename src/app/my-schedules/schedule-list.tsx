'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import type { CSSProperties } from 'react';
import type { SavedSchedule, ScheduleChange } from '@/lib/db/schedules';
import { changeSchedule } from './actions';
import styles from './my-schedules.module.css';

const days = [
  { code: 'M', label: 'Mon' },
  { code: 'T', label: 'Tue' },
  { code: 'W', label: 'Wed' },
  { code: 'R', label: 'Thu' },
  { code: 'F', label: 'Fri' },
];

type Meeting = SavedSchedule['sections'][number]['meetings'][number];

function formatTime(minutes: number) {
  const hour = Math.floor(minutes / 60) % 24;
  const minute = String(minutes % 60).padStart(2, '0');
  return `${hour % 12 || 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}`;
}

function formatTerm(term: string) {
  const label = term.replace('-', ' ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatMeeting({ days: meetingDays, startMin, endMin, location, online }: Meeting) {
  if (startMin === null || endMin === null) {
    return online ? 'Online async' : 'Time to be announced';
  }

  const labels = days.filter((day) => meetingDays.includes(day.code)).map((day) => day.label);
  const time = `${formatTime(startMin)} – ${formatTime(endMin)}`;
  return [labels.join(', '), time, online ? 'Online sync' : location].filter(Boolean).join(' · ');
}

function getScheduleSummary(schedule: SavedSchedule) {
  const values = schedule.sections.map(({ course }) => Number(course.credits));
  if (values.some((value) => !Number.isFinite(value))) return 'Variable credits';
  const credits = values.reduce((total, value) => total + value, 0);
  return `${credits} credits`;
}

export default function ScheduleList({ schedules, initialSelectedId, loadError }: {
  schedules: SavedSchedule[];
  initialSelectedId?: number;
  loadError?: string;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [termFilter, setTermFilter] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [showComparison, setShowComparison] = useState(false);
  const [rename, setRename] = useState<{ id: number; name: string } | null>(null);
  const [error, setError] = useState('');
  const [isUpdating, startUpdate] = useTransition();

  const terms = [...new Set(schedules.map((schedule) => schedule.plannedTerm))].sort();
  const selectedTerm = terms.includes(termFilter) ? termFilter : '';
  const visibleSchedules = schedules.filter((schedule) => (
    (!selectedTerm || schedule.plannedTerm === selectedTerm)
    && (!bookmarkedOnly || schedule.bookmarked)
  ));
  const selected = visibleSchedules.find(
    (schedule) => schedule.id === (selectedId ?? initialSelectedId),
  ) ?? visibleSchedules[0];

  const meetings = selected?.sections.flatMap(({ course, meetings: sectionMeetings }) => (
    sectionMeetings.flatMap(({ id, days: meetingDays, startMin, endMin }) => (
      startMin !== null && endMin !== null && endMin > startMin
        ? [{ id, days: meetingDays, start: startMin, end: endMin, code: course.code }]
        : []
    ))
  )) ?? [];

  const gridStart = Math.min(8, ...meetings.map((meeting) => Math.floor(meeting.start / 60))) * 60;
  const gridEnd = Math.max(16, ...meetings.map((meeting) => Math.ceil(meeting.end / 60))) * 60;
  const hours = Array.from(
    { length: (gridEnd - gridStart) / 60 },
    (_, index) => gridStart + index * 60,
  );

  function saveChanges(id: number, change: ScheduleChange) {
    setError('');
    startUpdate(async () => {
      try {
        const result = await changeSchedule(id, change);
        if (result.error) {
          setError(result.error);
        } else if (change.type === 'rename' || change.type === 'delete') {
          setRename((current) => (current?.id === id ? null : current));
        }
      } catch {
        setError('Could not update your saved schedules. Try again.');
      }
    });
  }

  function renameSchedule() {
    if (!rename) return;
    const name = rename.name.trim();
    if (!name) return;

    saveChanges(rename.id, { type: 'rename', name });
  }

  function deleteSchedule(schedule: SavedSchedule) {
    if (!window.confirm(`Delete "${schedule.name}"?`)) return;
    saveChanges(schedule.id, { type: 'delete' });
  }

  return (
    <main className={styles.page}>
      <header className={styles.titleBar}>
        <span><Link href="/">Home</Link> / My Schedules</span>
        <h1>My Schedules</h1>
      </header>

      <section className={styles.toolbar} aria-label="Schedule filters">
        <select
          aria-label="Semester"
          value={selectedTerm}
          onChange={(event) => setTermFilter(event.target.value)}
        >
          <option value="">All semesters</option>
          {terms.map((term) => <option key={term} value={term}>{formatTerm(term)}</option>)}
        </select>
        <label>
          <input
            type="checkbox"
            role="switch"
            checked={bookmarkedOnly}
            onChange={(event) => setBookmarkedOnly(event.target.checked)}
          />
          Bookmarked only
        </label>
        <Link className={styles.buildLink} href="/schedule-builder">Build a schedule</Link>
      </section>

      <div className={styles.panels}>
        <section className={styles.card}>
          <h2>Saved schedules</h2>
          {(loadError || error) && <p role="alert">{loadError || error}</p>}

          {!loadError && visibleSchedules.length === 0 && (
            <p>
              {bookmarkedOnly
                ? 'No bookmarked schedules.'
                : 'Save a schedule from Schedule Builder to see it here.'}
            </p>
          )}

          <ul className={styles.savedList}>
            {visibleSchedules.map((schedule) => {
              const position = schedules.findIndex((item) => item.id === schedule.id);

              return (
                <li key={schedule.id} className={selected?.id === schedule.id ? styles.active : ''}>
                  <button
                    type="button"
                    className={styles.scheduleName}
                    aria-pressed={selected?.id === schedule.id}
                    onClick={() => setSelectedId(schedule.id)}
                  >
                    {schedule.name}
                    <small className={styles.scheduleTerm}>{formatTerm(schedule.plannedTerm)}</small>
                  </button>

                  <button
                    type="button"
                    aria-label={`Bookmark ${schedule.name}`}
                    aria-pressed={schedule.bookmarked}
                    disabled={isUpdating}
                    onClick={() => saveChanges(
                      schedule.id,
                      { type: 'bookmark', bookmarked: !schedule.bookmarked },
                    )}
                  >
                    <svg width="17" height="20" viewBox="0 0 18 22" aria-hidden="true">
                      <path
                        d="M2 1h14v19l-7-5-7 5z"
                        fill={schedule.bookmarked ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        strokeWidth="1.5"
                      />
                    </svg>
                  </button>

                  <details className={styles.actions}>
                    <summary aria-label={`Actions for ${schedule.name}`}>⋯</summary>
                    <div>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={(event) => {
                          event.currentTarget.closest('details')?.removeAttribute('open');
                          setRename({ id: schedule.id, name: schedule.name });
                        }}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        disabled={isUpdating || position === 0}
                        onClick={() => saveChanges(schedule.id, { type: 'move', direction: 'up' })}
                      >
                        Move up
                      </button>
                      <button
                        type="button"
                        disabled={isUpdating || position === schedules.length - 1}
                        onClick={() => saveChanges(schedule.id, { type: 'move', direction: 'down' })}
                      >
                        Move down
                      </button>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => deleteSchedule(schedule)}
                      >
                        Delete schedule
                      </button>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>

          {rename && (
            <form
              className="mb-3"
              onSubmit={(event) => {
                event.preventDefault();
                renameSchedule();
              }}
            >
              <label htmlFor="schedule-name" className="form-label">Schedule name</label>
              <input
                key={rename.id}
                id="schedule-name"
                className="form-control"
                value={rename.name}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => setRename({ ...rename, name: event.target.value })}
                autoFocus
                required
                maxLength={80}
                readOnly={isUpdating}
              />
              <div className="d-flex gap-2 mt-2">
                <button
                  type="submit"
                  className="btn btn-success btn-sm"
                  disabled={isUpdating || !rename.name.trim()}
                >
                  Save name
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  disabled={isUpdating}
                  onClick={() => setRename(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <button
            type="button"
            className={styles.compare}
            aria-expanded={showComparison}
            disabled={visibleSchedules.length < 2}
            onClick={() => setShowComparison(!showComparison)}
          >
            {showComparison ? 'Hide comparison' : 'Compare schedules'}
          </button>

          {showComparison && visibleSchedules.length >= 2 && (
            <ul>
              {visibleSchedules.map((schedule) => (
                <li key={schedule.id}>{schedule.name} · {getScheduleSummary(schedule)}</li>
              ))}
            </ul>
          )}
        </section>

        <section className={styles.card}>
          {selected ? (
            <>
              <h2>{selected.name}</h2>
              <p className={styles.meta}>
                {formatTerm(selected.plannedTerm)} · {getScheduleSummary(selected)}
              </p>

              <div className={styles.calendarScroll}>
                <div className={styles.calendar} style={{ '--hours': hours.length } as CSSProperties}>
                  <div className={styles.calendarColumn}>
                    <strong>Time</strong>
                    <div className={styles.calendarBody}>
                      {hours.map((hour) => <span key={hour}>{formatTime(hour)}</span>)}
                    </div>
                  </div>

                  {days.map(({ code, label }) => (
                    <div className={styles.calendarColumn} key={code}>
                      <strong>{label}</strong>
                      <div className={styles.calendarBody}>
                        {meetings.filter((meeting) => meeting.days.includes(code)).map((meeting) => (
                          <div
                            key={meeting.id}
                            className={styles.courseBlock}
                            style={{
                              top: `${100 * (meeting.start - gridStart) / (gridEnd - gridStart)}%`,
                              height: `${100 * (meeting.end - meeting.start) / (gridEnd - gridStart)}%`,
                            }}
                          >
                            <b>{meeting.code}</b>
                            <small>{formatTime(meeting.start)} – {formatTime(meeting.end)}</small>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <h3>Classes in this schedule</h3>
              <ul className={styles.courseList}>
                {selected.sections.map(({ course, crn, number, meetings: sectionMeetings }) => (
                  <li key={crn}>
                    <b>{course.code}</b> · {course.title}
                    <div>{number ? `Section-${number} · ` : ''}CRN: {crn} · {course.credits} credits</div>
                    {sectionMeetings.map((meeting) => <div key={meeting.id}>{formatMeeting(meeting)}</div>)}
                    {sectionMeetings.length === 0 && <div>Meeting time to be announced</div>}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>It looks like you don&apos;t have any schedules saved. Go to Schedule Builder to create one!</p>
          )}
        </section>
      </div>
    </main>
  );
}