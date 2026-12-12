'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Badge, Button, Modal, Spinner } from 'react-bootstrap';
import { courseNumber, courseStatus, type CourseStatus } from '@/data/icsCourses';
import { useEffect, useRef, useState, useTransition } from 'react';
import { CheckCircleFill, Plus, XCircleFill } from 'react-bootstrap-icons';
import type { CSSProperties } from 'react';
import type { SavedSchedule, ScheduleChange } from '@/lib/db/schedules';
import { completionSource } from '@/lib/schedule-completion';
import { ICS_COURSE_TERM, isPastScheduleTerm } from '@/lib/schedule-builder';
import { scheduleDraftHref } from '../schedule-builder/schedule-draft';
import { useRevealOnce } from '../schedule-builder/builder-slide';
import ScheduleCalendar from '../schedule-builder/schedule-calendar';
import { scheduleCourseColor } from '../schedule-builder/schedule-presentation';
import { GRADE_OPTIONS } from '@/lib/transcript';
import { setMyCourseGrade } from '@/lib/db/completed-courses';
import { changeSchedule } from './actions';
import { getScheduleStats } from './compare-stats';
import styles from './my-schedules.module.css';
import builderStyles from '../schedule-builder/schedule-builder.module.css';
import builderPageStyles from '../schedule-builder/manual/manual-builder.module.css';

const days = [
  { code: 'M', label: 'Mon' },
  { code: 'T', label: 'Tue' },
  { code: 'W', label: 'Wed' },
  { code: 'R', label: 'Thu' },
  { code: 'F', label: 'Fri' },
];

type Section = SavedSchedule['sections'][number];
type Meeting = Section['meetings'][number];
type CourseColors = (code: string) => CSSProperties;
type ViewMode = 'browse' | 'choose' | 'compare';
type DeleteDialog = {
  id: number;
  name: string;
  completedCodes: string[];
  inHistory: boolean;
  stage: 'confirm' | 'deleting' | 'success' | 'error';
  message?: string;
};

function formatTime(minutes: number) {
  const hour = Math.floor(minutes / 60) % 24;
  const minute = String(minutes % 60).padStart(2, '0');
  return `${hour % 12 || 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}`;
}

function formatTerm(term: string) {
  const label = term.replace('-', ' ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatMeeting(meeting: Meeting) {
  const { days: meetingDays, startMin, endMin, location, online } = meeting;

  if (startMin === null || endMin === null) {
    return online ? 'Online async' : 'Time to be announced';
  }

  const dayLabels = days
    .filter((day) => meetingDays.includes(day.code))
    .map((day) => day.label);

  return [
    dayLabels.join(', '),
    `${formatTime(startMin)} – ${formatTime(endMin)}`,
    online ? 'Online sync' : location,
  ].filter(Boolean).join(' · ');
}

function getScheduleSummary(schedule: SavedSchedule) {
  const values = schedule.sections.map(({ course }) => Number(course.credits));
  if (values.some((value) => !Number.isFinite(value))) return 'Variable credits';
  const total = values.reduce((sum, value) => sum + value, 0);
  return `${total} credits`;
}

function scheduleLabel(schedule: SavedSchedule) {
  return `${schedule.name} · ${formatTerm(schedule.plannedTerm)} · #${schedule.id}`;
}

function getMeetings(schedule?: SavedSchedule) {
  return schedule?.sections.flatMap(({ course, meetings }) => (
    meetings.flatMap(({ id, days: meetingDays, startMin, endMin }) => {
      if (startMin === null || endMin === null || endMin <= startMin) return [];

      return [{
        id,
        days: meetingDays,
        startMin,
        endMin,
        code: course.code,
      }];
    })
  )) ?? [];
}

type CalendarMeetings = ReturnType<typeof getMeetings>;

function getCalendarRange(meetings: CalendarMeetings) {
  const firstHour = Math.min(8, ...meetings.map((m) => Math.floor(m.startMin / 60)));
  const lastHour = Math.max(17, ...meetings.map((m) => Math.ceil(m.endMin / 60)));
  return { start: firstHour * 60, end: lastHour * 60 };
}

const statusBadge: Record<CourseStatus, string> = {
  Core: 'success',
  Undergraduate: 'primary',
  Graduate: 'info',
  Noncredit: 'secondary',
};

function CourseBadges({ code }: { code: string }) {
  const status = courseStatus(code);
  const level = courseNumber(code) >= 500 ? 'Graduate' : 'Undergraduate';

  return (
    <span className="d-flex flex-wrap gap-1 mb-2">
      <Badge bg={statusBadge[status]}>{status}</Badge>
      {status === 'Core' && <Badge bg={statusBadge[level]}>{level}</Badge>}
    </span>
  );
}

// One block per class that fills its table cell, colored like the calendar; clicking it reveals the details.
function ClassDetails({ sections, colors, openKey, onToggle }: {
  sections: Section[];
  colors: CourseColors;
  openKey: string | null;
  onToggle: (key: string) => void;
}) {
  return (
    <ul className={styles.courseBlocks}>
      {sections.map(({ course, crn, number, meetings }) => {
        const first = meetings.find((meeting) => meeting.startMin !== null);
        const open = openKey === crn;
        return (
          <li key={crn} style={colors(course.code)}>
            <button type="button" className={styles.courseBlock} aria-expanded={open} onClick={() => onToggle(crn)}>
              <span className={styles.courseTitle}>{course.title}</span>
              <small>
                {first?.startMin != null ? `${[...first.days].join('')} ${formatTime(first.startMin)}` : 'TBA'} · {course.credits} cr
              </small>
            </button>
            {open && <div className={styles.courseMore}>
              <CourseBadges code={course.code} />
              <dl className={builderStyles.sectionFacts}>
                {number && <><dt>Section</dt><dd>{number}</dd></>}
                <dt>CRN</dt><dd>{crn}</dd>
                <dt>Meets</dt><dd>{meetings.length
                  ? meetings.map((meeting) => <div key={meeting.id}>{formatMeeting(meeting)}</div>)
                  : 'Meeting time to be announced'}</dd>
              </dl>
            </div>}
          </li>
        );
      })}
    </ul>
  );
}

function ClassRows({ sections, colors }: { sections: Section[]; colors: CourseColors }) {
  return (
    <ul className={styles.classRows}>
      {sections.map(({ course, crn, meetings }) => (
        <li key={crn} style={colors(course.code)}>
          <strong>{course.code}</strong>
          <span>{course.title}</span>
          <small>{meetings.length ? meetings.map(formatMeeting).join(' + ') : 'Meeting time to be announced'}</small>
        </li>
      ))}
    </ul>
  );
}

function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} hr`, rest && `${rest} min`].filter(Boolean).join(' ') || 'None';
}

function CompareStats({ schedule }: { schedule: SavedSchedule }) {
  const stats = getScheduleStats(schedule);
  const items = [
    ['Days on campus', String(stats.campusDays)],
    ['Class time', `${Math.round(stats.weeklyMinutes / 6) / 10} hrs/week`],
    ['Earliest start', stats.firstStart === null ? 'None' : formatTime(stats.firstStart)],
    ['Latest end', stats.lastEnd === null ? 'None' : formatTime(stats.lastEnd)],
    ['Longest gap', formatDuration(stats.longestGap)],
    ['Format', `${stats.inPerson} in person · ${stats.online} online`],
  ];
  return (
    <dl className={styles.compareStats}>
      {items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

function Comparison({ pair, colors, onExit }: {
  pair: [SavedSchedule, SavedSchedule];
  colors: CourseColors;
  onExit: () => void;
}) {
  const blocks = pair.map((schedule) => getMeetings(schedule));
  const range = getCalendarRange(blocks.flat());
  const [differencesOnly, setDifferencesOnly] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);

  const courseCodes = [...new Set(
    pair.flatMap((schedule) => schedule.sections.map(({ course }) => course.code)),
  )].sort();

  const rows = courseCodes.map((code) => {
    const left = pair[0].sections.filter(({ course }) => course.code === code);
    const right = pair[1].sections.filter(({ course }) => course.code === code);

    const rightCrns = new Set(right.map((section) => section.crn));
    const sameSections = left.length === right.length
      && left.every((section) => rightCrns.has(section.crn));

    let difference = '';
    let side: 'left' | 'right' | undefined;
    if (left.length === 0) {
      difference = 'Only in right schedule';
      side = 'right';
    } else if (right.length === 0) {
      difference = 'Only in left schedule';
      side = 'left';
    } else if (!sameSections) {
      difference = 'Different section';
    }

    return { code, left, right, difference, side };
  });

  const different = new Set(rows.filter((row) => row.difference).map((row) => row.code));
  const focused = hovered ?? pinned;
  // A picked course is spotlit; shared courses fade when showing differences only.
  const emphasis = (code: string) => {
    if (focused) return code === focused ? 'focus' : 'dim';
    return differencesOnly && !different.has(code) ? 'dim' : undefined;
  };
  const visibleRows = differencesOnly ? rows.filter((row) => row.difference) : rows;

  return (
    <section className={styles.card} aria-label="Schedule comparison">
      <div className={styles.compareHeader}>
        <div>
          <h2>Compare schedules</h2>
          <p className={styles.compareNote}>Pick a course below to spot it on both calendars, or show differences only to fade the courses they share.</p>
        </div>
        <button type="button" className="btn btn-outline-success" onClick={onExit}>
          Leave comparison
        </button>
      </div>

      <div
        className={styles.compareScroll}
        role="region"
        tabIndex={0}
        aria-label="Side-by-side calendars and course comparison"
      >
        <div className={styles.compareContent}>
          <div className={styles.pair}>
            {pair.map((schedule, index) => (
              <section key={schedule.id} className={styles.comparePanel} data-side={index ? 'right' : 'left'} aria-label={schedule.name}>
                <span className={styles.sideTag} data-side={index ? 'right' : 'left'}>{index ? 'Right schedule' : 'Left schedule'}</span>
                <h3>{schedule.name}</h3>
                <div className={`${styles.meta} ${builderPageStyles.summaryMeta}`}>
                  <p className="m-0">{formatTerm(schedule.plannedTerm)} · {schedule.sections.length} {schedule.sections.length === 1 ? 'course' : 'courses'}</p>
                  <span className={builderPageStyles.creditsBadge}>{getScheduleSummary(schedule)}</span>
                </div>
                <CompareStats schedule={schedule} />
                <ScheduleCalendar meetings={blocks[index]} range={range} color={colors} emphasis={emphasis} />
              </section>
            ))}
          </div>

          <div className={styles.compareTableHead}>
            <h3 className="m-0">Course by course</h3>
            <div className="form-check form-switch mb-0">
              <input
                id="differences-only"
                className={`form-check-input ${styles.differenceSwitch}`}
                type="checkbox"
                role="switch"
                checked={differencesOnly}
                onChange={(event) => setDifferencesOnly(event.target.checked)}
              />
              <label className="form-check-label" htmlFor="differences-only">
                Show differences only
              </label>
            </div>
          </div>
          <table className={styles.summary}>
            <thead>
              <tr>
                <th scope="col">Course</th>
                {pair.map((schedule, index) => (
                  <th key={schedule.id} scope="col" data-side={index ? 'right' : 'left'}>{scheduleLabel(schedule)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map(({ code, left, right, difference, side }) => (
                <tr key={code} data-focus={focused === code || undefined}
                  onMouseEnter={() => setHovered(code)} onMouseLeave={() => setHovered(null)}>
                  <th scope="row">
                    <button type="button" className={styles.courseSpot} aria-pressed={pinned === code}
                      title="Show on both calendars"
                      onClick={() => setPinned(pinned === code ? null : code)}>
                      {code}
                    </button>
                    {difference && <span className={styles.differenceTag} data-side={side}>{difference}</span>}
                  </th>

                  {[left, right].map((sections, index) => (
                    <td key={pair[index].id}>
                      {sections.length > 0
                        ? <ClassDetails sections={sections} colors={colors} openKey={openKey}
                          onToggle={(key) => setOpenKey(openKey === key ? null : key)} />
                        : <span className="text-secondary">Not in this schedule</span>}
                    </td>
                  ))}
                </tr>
              ))}

              {differencesOnly && visibleRows.length === 0 && (
                <tr>
                  <td colSpan={3} className="text-center text-muted py-3">
                    Both schedules contain the same sections.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export default function ScheduleList({ schedules, initialSelectedId, loadError, currentMonth, completedCourses }: {
  schedules: SavedSchedule[];
  currentMonth: number;
  completedCourses: { courseCode: string; grade: string | null; source: string }[];
  initialSelectedId?: number;
  loadError?: string;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [historyView, setHistoryView] = useState<boolean | null>(null);
  const [completedName, setCompletedName] = useState<string | null>(null);
  // Grade entry after "Mark complete": codes is the schedule's courses, grades is what's picked so far.
  const [gradeEntry, setGradeEntry] = useState<{ codes: string[]; grades: Record<string, string>; open: boolean; saving: boolean; error: string } | null>(null);
  const [termFilter, setTermFilter] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [mode, setMode] = useState<ViewMode>('browse');
  const [pairIds, setPairIds] = useState<[number, number]>([0, 0]);
  const [rename, setRename] = useState<{ id: number; name: string } | null>(null);
  const [error, setError] = useState('');
  const [completion, setCompletion] = useState<SavedSchedule | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [poppedId, setPoppedId] = useState<number | null>(null);
  useRevealOnce();
  const stopDragGhost = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDragGhost.current?.(), []);
  const [drop, setDrop] = useState<{ id: number; side: 'before' | 'after' } | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialog | null>(null);
  const [isUpdating, startUpdate] = useTransition();
  const savedListRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    function closeOutsideMenus(event: PointerEvent) {
      if (!(event.target instanceof Node)) return;
      const { target } = event;
      savedListRef.current?.querySelectorAll<HTMLDetailsElement>('details[open]').forEach((menu) => {
        if (!menu.contains(target)) menu.open = false;
      });
    }
    document.addEventListener('pointerdown', closeOutsideMenus, true);
    return () => document.removeEventListener('pointerdown', closeOutsideMenus, true);
  }, []);

  const terms = [...new Set(schedules.map((schedule) => schedule.plannedTerm))].sort();
  const selectedTerm = terms.includes(termFilter) ? termFilter : '';

  const completedScheduleIds = new Set(completedCourses.flatMap(({ source }) => completionSource(source).scheduleIds));
  function belongsInHistory(schedule: SavedSchedule) {
    return isPastScheduleTerm(schedule.plannedTerm, currentMonth)
      || completedScheduleIds.has(schedule.id);
  }
  const linkedSchedule = schedules.find((schedule) => schedule.id === initialSelectedId);
  const pastOnly = historyView ?? Boolean(linkedSchedule && belongsInHistory(linkedSchedule));

  const visibleSchedules = schedules.filter((schedule) => (
    pastOnly === belongsInHistory(schedule)
    && (!selectedTerm || schedule.plannedTerm === selectedTerm)
    && (!bookmarkedOnly || schedule.bookmarked)
  ));

  const selected = visibleSchedules.find(
    (schedule) => schedule.id === (selectedId ?? initialSelectedId),
  ) ?? visibleSchedules[0];

  const meetings = getMeetings(selected);
  const courseCodes = [...new Set(
    schedules.flatMap((schedule) => schedule.sections.map(({ course }) => course.code)),
  )].sort();

  function colors(code: string): CSSProperties {
    return scheduleCourseColor(courseCodes.indexOf(code));
  }

  // Past schedules only compare with past ones, and current with current.
  const comparable = schedules.filter((schedule) => belongsInHistory(schedule) === pastOnly);
  const left = schedules.find((schedule) => schedule.id === pairIds[0]);
  const right = schedules.find((schedule) => schedule.id === pairIds[1]);

  function beginComparison() {
    const first = selected ?? comparable[0];
    const second = comparable.find((schedule) => schedule.id !== first?.id);

    if (!first || !second) return;

    setPairIds([first.id, second.id]);
    setMode(comparable.length === 2 ? 'compare' : 'choose');
  }

  function saveChanges(id: number, change: ScheduleChange) {
    setError('');
    startUpdate(async () => {
      try {
        const result = await changeSchedule(id, change);
        if (result.error) {
          setError(result.error);
        } else if (change.type === 'completeCourses') {
          const done = schedules.find((item) => item.id === id);
          if (done) {
            const codes = [...new Set(done.sections.map(({ course }) => course.code))];
            const known = new Map(completedCourses.map(({ courseCode, grade }) => [courseCode, grade ?? '']));
            setGradeEntry({ codes, grades: Object.fromEntries(codes.map((code) => [code, known.get(code) ?? ''])), open: false, saving: false, error: '' });
            setCompletedName(done.name);
          }
          // Preserve the current view even when the direct-linked schedule moves into history.
          setHistoryView(pastOnly);
          if (!pastOnly && selected?.id === id) {
            const index = visibleSchedules.findIndex((schedule) => schedule.id === id);
            const next = visibleSchedules[index + 1] ?? visibleSchedules[index - 1];
            setSelectedId(next?.id ?? null);
          }
        } else if (change.type === 'rename' || change.type === 'delete') {
          setRename((current) => (current?.id === id ? null : current));
        }
      } catch {
        setError('Could not update your saved schedules. Try again.');
      }
    });
  }

  function closeCompleted() {
    setCompletedName(null);
    setGradeEntry(null);
  }

  async function saveGrades() {
    if (!gradeEntry) return;
    setGradeEntry({ ...gradeEntry, saving: true, error: '' });
    // Only courses that got a grade are written; setMyCourseGrade is the same action My Profile uses.
    const results = await Promise.all(Object.entries(gradeEntry.grades).filter(([, grade]) => grade)
      .map(([code, grade]) => setMyCourseGrade(code, grade).catch(() => ({ ok: false as const, error: '' }))));
    if (results.some((result) => !result.ok)) {
      setGradeEntry({ ...gradeEntry, saving: false, error: 'Some grades could not be saved. Try again, or add them from My Profile.' });
      return;
    }
    router.refresh();
    closeCompleted();
  }

  function renameSchedule() {
    if (!rename) return;
    const name = rename.name.trim();
    if (name) saveChanges(rename.id, { type: 'rename', name });
  }

 function deleteSchedule(schedule: SavedSchedule) {
  setDeleteDialog({
    id: schedule.id,
    name: schedule.name,
    inHistory: belongsInHistory(schedule),
    completedCodes: completedCourses.filter(({ source, grade }) => source === `schedule:${schedule.id}` && grade === null)
      .map(({ courseCode }) => courseCode).sort(),
    stage: 'confirm',
  });
}

async function confirmDelete() {
  if (!deleteDialog || deleteDialog.stage !== 'confirm') return;

  const target = deleteDialog;
  setDeleteDialog({ ...target, stage: 'deleting' });

  try {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 750));
    const result = await changeSchedule(target.id, { type: 'delete', completedCodes: target.completedCodes });

    if (result.error) {
      setDeleteDialog({ ...target, stage: 'error', message: result.error });
      return;
    }

    setRename((current) => (current?.id === target.id ? null : current));
    setDeleteDialog({ ...target, stage: 'success' });
  } catch {
    setDeleteDialog({
      ...target,
      stage: 'error',
      message: 'Could not confirm the deletion. Refresh My Schedules to check whether the schedule is still there.',
    });
  }
}

  return (
    <main className={styles.page}>
      <header className={styles.titleBar}>
        <div>
          <span><Link href="/">Home</Link> / My Schedules</span>
          <h1>My Schedules</h1>
        </div>
        <Link className={styles.buildLink} href="/schedule-builder"><Plus size={22} aria-hidden="true" /> Build a schedule</Link>
      </header>

      {mode === 'compare' && left && right ? (
        <Comparison pair={[left, right]} colors={colors} onExit={() => setMode('browse')} />
      ) : mode === 'choose' ? (
        <section className={styles.card}>
          <h2>Which schedules do you want to compare?</h2>
          <p className={styles.compareNote}>{pastOnly ? 'Past schedules are compared with other past schedules.' : 'Current schedules are compared with other current schedules.'}</p>

          {/* Two lists side by side; a schedule picked on one side is grayed out on the other. */}
          <div className={styles.chooser}>
            {pairIds.map((id, index) => {
              const side = index === 0 ? 'left' : 'right';
              const otherId = pairIds[index === 0 ? 1 : 0];
              return (
                <fieldset key={side} className={styles.chooseSide} data-side={side}>
                  <legend>{index === 0 ? 'Left schedule' : 'Right schedule'}</legend>
                  {comparable.map((schedule) => (
                    <label key={schedule.id} className={styles.chooseItem}>
                      <input type="radio" name={`compare-${side}`} className="visually-hidden" checked={schedule.id === id}
                        disabled={schedule.id === otherId}
                        onChange={() => setPairIds(index === 0 ? [schedule.id, otherId] : [otherId, schedule.id])} />
                      <strong>{schedule.name}</strong>
                      <small>{formatTerm(schedule.plannedTerm)} · {getScheduleSummary(schedule)}</small>
                      <span className={styles.chooseCourses}>
                        {schedule.sections.map(({ course, crn }) => (
                          <span key={crn} style={colors(course.code)}>{course.code}</span>
                        ))}
                      </span>
                    </label>
                  ))}
                </fieldset>
              );
            })}
          </div>

          {left && right && left.id === right.id && <p>Choose two different schedules.</p>}

          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-success"
              disabled={!left || !right || left.id === right.id}
              onClick={() => setMode('compare')}
            >
              Compare
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setMode('browse')}
            >
              Cancel
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className={styles.panels}>
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <h2>{pastOnly ? 'Past schedules' : 'Saved schedules'}</h2>
                <button type="button" className={styles.compareButton} disabled={comparable.length < 2} onClick={beginComparison}
                  aria-label="Compare schedules" title={comparable.length < 2 ? `You need at least two ${pastOnly ? 'past' : 'current'} schedules to compare.` : undefined}>
                  Compare
                </button>
              </div>
              <div className={styles.filters} role="group" aria-label="Schedule filters">
                <select aria-label="Semester" value={selectedTerm} onChange={(event) => setTermFilter(event.target.value)}>
                  <option value="">All semesters</option>
                  {terms.map((term) => (
                    <option key={term} value={term}>{formatTerm(term)}</option>
                  ))}
                </select>
                <label>
                  <input type="checkbox" role="switch" checked={bookmarkedOnly} onChange={(event) => setBookmarkedOnly(event.target.checked)} />
                  Bookmarked only
                </label>
                <label>
                  <input type="checkbox" role="switch" checked={pastOnly} onChange={(event) => setHistoryView(event.target.checked)} />
                  Past schedules only
                </label>
              </div>
              {(loadError || error) && <p role="alert" className={builderStyles.stateNote} data-kind="error">{loadError || error}</p>}

              {!loadError && visibleSchedules.length === 0 && (
                <p className={builderStyles.stateNote} data-kind="empty">
                  {schedules.length === 0
                    ? 'You currently have no schedules made. Click Build Schedule to create one!'
                    : pastOnly ? 'No past or completed schedules match these filters.' : 'No saved schedules match these filters.'}
                </p>
              )}

              <ul ref={savedListRef} className={styles.savedList}>
                {visibleSchedules.map((schedule, index) => {

                  return (
                    <li
                      key={schedule.id}
                      className={selected?.id === schedule.id ? styles.active : ''}
                      data-dragging={dragId === schedule.id || undefined}
                      data-drop={drop?.id === schedule.id ? drop.side : undefined}
                      onDragOver={(event) => {
                        if (dragId === null || dragId === schedule.id || isUpdating) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'move';
                        const bounds = event.currentTarget.getBoundingClientRect();
                        const side = event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
                        setDrop({ id: schedule.id, side });
                      }}
                      onDragLeave={(event) => {
                        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDrop(null);
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        if (dragId !== null && dragId !== schedule.id && !isUpdating) {
                          const bounds = event.currentTarget.getBoundingClientRect();
                          const side = event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
                          saveChanges(dragId, { type: 'move', targetId: schedule.id, side });
                        }
                        stopDragGhost.current?.();
                        setDragId(null);
                        setDrop(null);
                      }}
                    >
                      <button
                        type="button"
                        className={styles.scheduleName}
                        draggable={!isUpdating && visibleSchedules.length > 1}
                        title="Drag to reorder, or use Alt + Up or Down"
                        aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                        onDragStart={(event) => {
                          event.dataTransfer.setData('text/plain', String(schedule.id));
                          event.dataTransfer.effectAllowed = 'move';
                          // The browser's own drag image is faded, so hide it and move a solid copy of the row with the pointer.
                          // Must be attached to the page, or Chrome ignores it and shows the faded default image.
                          const blank = document.createElement('div');
                          blank.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0.01;pointer-events:none';
                          document.body.append(blank);
                          event.dataTransfer.setDragImage(blank, 0, 0);
                          setTimeout(() => blank.remove(), 0);
                          const preview = document.createElement('div');
                          preview.style.width = `${event.currentTarget.closest('li')?.offsetWidth ?? 0}px`;
                          preview.className = styles.dragPreview;
                          preview.setAttribute('aria-hidden', 'true');
                          const title = document.createElement('strong');
                          title.textContent = schedule.name;
                          const semester = document.createElement('small');
                          semester.textContent = formatTerm(schedule.plannedTerm);
                          preview.append(title, semester);
                          document.body.append(preview);
                          const follow = (moved: DragEvent) => {
                            if (moved.clientX || moved.clientY) preview.style.transform = `translate(${moved.clientX + 12}px, ${moved.clientY + 12}px)`;
                          };
                          follow(event.nativeEvent);
                          document.addEventListener('dragover', follow);
                          stopDragGhost.current = () => { document.removeEventListener('dragover', follow); preview.remove(); };
                          setDragId(schedule.id);
                        }}
                        onDragEnd={() => { stopDragGhost.current?.(); setDragId(null); setDrop(null); }}
                        onKeyDown={(event) => {
                          if (!event.altKey || isUpdating || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
                          event.preventDefault();
                          const up = event.key === 'ArrowUp';
                          const target = visibleSchedules[index + (up ? -1 : 1)];
                          if (target) saveChanges(schedule.id, { type: 'move', targetId: target.id, side: up ? 'before' : 'after' });
                        }}
                        aria-pressed={selected?.id === schedule.id}
                        onClick={() => setSelectedId(schedule.id)}
                      >
                        {schedule.name}
                        <small className={styles.scheduleTerm}>
                          {formatTerm(schedule.plannedTerm)} · {getScheduleSummary(schedule)}
                        </small>
                      </button>

                      <button
                        type="button"
                        aria-label={`Bookmark ${schedule.name}`}
                        aria-pressed={schedule.bookmarked}
                        className={styles.bookmark}
                        data-pop={(poppedId === schedule.id && schedule.bookmarked) || undefined}
                        disabled={isUpdating}
                        onAnimationEnd={() => setPoppedId(null)}
                        onClick={() => {
                          setPoppedId(schedule.id);
                          saveChanges(schedule.id, { type: 'bookmark', bookmarked: !schedule.bookmarked });
                        }}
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
                            disabled={isUpdating || !schedule.sections.length}
                            onClick={(event) => {
                              event.currentTarget.closest('details')?.removeAttribute('open');
                              setCompletion(schedule);
                            }}
                          >
                            Mark courses complete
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
                  <label htmlFor="schedule-name" className="form-label">
                    Schedule name
                  </label>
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
            </section>

            <section className={styles.card}>
              <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                <h2>{selected?.name ?? 'Schedule preview'}</h2>
                {selected?.plannedTerm === ICS_COURSE_TERM.toLowerCase().replace(' ', '-') && selected.sections.length > 0 && (
                  <Link className="btn btn-outline-success btn-sm"
                    href={scheduleDraftHref('manual', selected.sections.map(({ crn }) => crn))}>
                    Edit in Manual Builder
                  </Link>
                )}
              </div>

              <div key={selected?.id ?? 'none'} className={styles.previewSwap}>
              {selected && (
                <div className={`${styles.meta} ${builderPageStyles.summaryMeta}`}>
                  <p className="m-0">{formatTerm(selected.plannedTerm)} · {selected.sections.length} {selected.sections.length === 1 ? 'course' : 'courses'}</p>
                  <span className={builderPageStyles.creditsBadge}>{getScheduleSummary(selected)}</span>
                </div>
              )}

              <ScheduleCalendar meetings={meetings} color={colors} />

              <h3>Classes in this schedule</h3>
              {selected?.sections.length
                ? <ClassRows sections={selected.sections} colors={colors} />
                : <p className={builderStyles.stateNote} data-kind="empty">No classes to display.</p>}
              </div>

            </section>
          </div>

          
        </>
      )}
      {completedName && (
        <Modal show centered onHide={closeCompleted} aria-labelledby="completion-success-title" className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`}>
          <Modal.Header closeButton className={builderStyles.noticeHeader}>
            <Modal.Title as="h2" id="completion-success-title" className={builderStyles.noticeTitle}>Courses marked complete</Modal.Title>
          </Modal.Header>
          <Modal.Body className={`${gradeEntry?.open ? '' : 'text-center '}${builderStyles.noticeBody}`} role="status">
            {gradeEntry?.open ? (
              <>
                <p>Pick a grade for each course. Leave a course as &ldquo;No grade&rdquo; to skip it. Grades are saved to <Link href="/profile">My Profile</Link>.</p>
                <ul className="list-unstyled mb-0">
                  {gradeEntry.codes.map((code) => (
                    <li key={code} className="d-flex align-items-center justify-content-between gap-3 mb-2">
                      <label htmlFor={`grade-${code}`} className="fw-semibold">{code}</label>
                      <select id={`grade-${code}`} className="form-select w-auto" value={gradeEntry.grades[code]} disabled={gradeEntry.saving}
                        onChange={(event) => setGradeEntry({ ...gradeEntry, grades: { ...gradeEntry.grades, [code]: event.target.value } })}>
                        <option value="">No grade</option>
                        {GRADE_OPTIONS.map((grade) => <option key={grade} value={grade}>{grade}</option>)}
                      </select>
                    </li>
                  ))}
                </ul>
                {gradeEntry.error && <p className="text-danger mt-2 mb-0" role="alert">{gradeEntry.error}</p>}
              </>
            ) : (
              <>
                <CheckCircleFill size={48} className="text-success mb-3" aria-hidden="true" />
                <p className={gradeEntry ? undefined : 'mb-0'}>The courses from <strong>{completedName}</strong> are on your <Link href="/profile">completed-course checklist</Link>. The schedule is in Past schedules.</p>
                {gradeEntry && <p className="mb-0">Would you like to enter grades for these courses now?</p>}
              </>
            )}
          </Modal.Body>
          <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
            {gradeEntry?.open ? (
              <>
                <Button variant="outline-secondary" disabled={gradeEntry.saving} onClick={closeCompleted}>Skip</Button>
                <Button variant="success" disabled={gradeEntry.saving} onClick={saveGrades}>Save grades</Button>
              </>
            ) : gradeEntry ? (
              <>
                <Button variant="outline-secondary" onClick={closeCompleted}>Not now</Button>
                <Button variant="success" onClick={() => setGradeEntry({ ...gradeEntry, open: true })}>Enter grades</Button>
              </>
            ) : <Button variant="success" onClick={closeCompleted}>Done</Button>}
          </Modal.Footer>
        </Modal>
      )}
      {completion && (
        <Modal show centered onHide={() => setCompletion(null)} aria-labelledby="complete-courses-title" className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`}>
          <Modal.Header closeButton className={builderStyles.noticeHeader}>
            <Modal.Title as="h2" id="complete-courses-title" className={builderStyles.noticeTitle}>Mark courses complete?</Modal.Title>
          </Modal.Header>
          <Modal.Body className={builderStyles.noticeBody}>
            Add the courses from <strong>{completion.name}</strong> to your Profile checklist?
            <p className="my-2">{completion.sections.map(({ course }) => course.code).join(', ')}</p>
            Existing grades and completed-course records will be kept.
          </Modal.Body>
          <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
            <Button variant="outline-secondary" onClick={() => setCompletion(null)}>Cancel</Button>
            <Button variant="success" disabled={isUpdating} onClick={() => {
              saveChanges(completion.id, { type: 'completeCourses' });
              setCompletion(null);
            }}>Mark courses complete</Button>
          </Modal.Footer>
        </Modal>
      )}
      {deleteDialog && (
  <Modal
    show
    centered
    aria-labelledby="delete-schedule-title"
    className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`}
    backdrop={deleteDialog.stage === 'deleting' ? 'static' : true}
    keyboard={deleteDialog.stage !== 'deleting'}
    onHide={() => {
      if (deleteDialog.stage !== 'deleting') setDeleteDialog(null);
    }}
  >
    <Modal.Header closeButton={deleteDialog.stage !== 'deleting'} className={builderStyles.noticeHeader}>
      <Modal.Title as="h2" id="delete-schedule-title" className={builderStyles.noticeTitle}>
        {{
          confirm: 'Delete this schedule?',
          deleting: 'Deleting schedule…',
          success: 'Schedule successfully deleted!',
          error: 'Deletion issue',
        }[deleteDialog.stage]}
      </Modal.Title>
    </Modal.Header>

    <Modal.Body className={builderStyles.noticeBody}>
      {deleteDialog.stage === 'confirm' && (
        <>
          <p className={deleteDialog.inHistory || deleteDialog.completedCodes.length ? undefined : 'mb-0'}>
            Delete <strong>{deleteDialog.name}</strong> from My Schedules? This cannot be undone.
          </p>
          {deleteDialog.completedCodes.length > 0 && (
            <p className="alert alert-warning mb-0">
              Deleting this schedule also removes these courses from Completed Courses in My Profile:{' '}
              <strong>{deleteDialog.completedCodes.join(', ')}</strong>.
            </p>
          )}
          {deleteDialog.inHistory && deleteDialog.completedCodes.length === 0 && (
            <p className="alert alert-info mb-0">Deleting this past schedule keeps your existing Completed Courses entries in My Profile.</p>
          )}
        </>
      )}

      {deleteDialog.stage === 'deleting' && (
        <div className="d-flex align-items-center gap-3 py-2" role="status">
          <Spinner animation="border" variant="danger" aria-hidden="true" />
          <span>Deleting <strong>{deleteDialog.name}</strong>…</span>
        </div>
      )}

      {deleteDialog.stage === 'success' && (
        <div className="text-center py-2" role="status">
          <CheckCircleFill size={48} className="text-success mb-3" aria-hidden="true" />
          <p className="mb-0">
            <strong>{deleteDialog.name}</strong> was removed from My Schedules.
          </p>
        </div>
      )}

      {deleteDialog.stage === 'error' && (
        <div className="text-center py-2" role="alert">
          <XCircleFill size={48} className="text-danger mb-3" aria-hidden="true" />
          <p className="mb-0">{deleteDialog.message}</p>
        </div>
      )}
    </Modal.Body>

    {deleteDialog.stage !== 'deleting' && (
      <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
        {deleteDialog.stage === 'confirm' ? (
          <>
            <Button
              autoFocus
              variant="outline-secondary"
              onClick={() => setDeleteDialog(null)}
            >
              Keep schedule
            </Button>
            <Button variant="danger" onClick={confirmDelete}>
              Delete schedule
            </Button>
          </>
        ) : (
          <Button variant="outline-secondary" onClick={() => setDeleteDialog(null)}>
            {deleteDialog.stage === 'success' ? 'Done' : 'Close'}
          </Button>
        )}
      </Modal.Footer>
    )}
  </Modal>
)}
    </main>
  );
}