'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Badge, Modal } from 'react-bootstrap';
import { Search } from 'react-bootstrap-icons';
import { ATTRIBUTE_LABELS } from '@/data/attributeLabels';
import type { CourseStatus } from '@/data/icsCourses';
import type { MeetingData } from '@/lib/parse-meetings';
import ScheduleSave from '../schedule-save';
import { useScheduleLeaveWarning } from '../use-schedule-leave-warning';
import styles from './manual-builder.module.css';

type Section = {
  crn: string;
  number: string;
  credits: string;
  format: string;
  status: string;
  meetings: MeetingData[];
  attributes: string[];
};

export type ManualCourse = {
  code: string;
  title: string;
  status: CourseStatus;
  sections: Section[];
};

type Selection = { code: string; section: Section };
type TimedMeeting = MeetingData & { startMin: number; endMin: number };

const days = [
  ['M', 'Mon'], ['T', 'Tue'], ['W', 'Wed'], ['R', 'Thu'], ['F', 'Fri'], ['S', 'Sat'], ['U', 'Sun'],
] as const;
const categories = ['All ICS', 'Core', 'Undergraduate', 'Graduate'] as const;
const groups = ['ICS', 'Other Courses', 'Gen Eds'] as const;
const degreeCatalog = 'https://catalog.manoa.hawaii.edu/preview_program.php?catoid=4&poid=1682&print';
const badgeColors: Record<CourseStatus, string> = {
  Core: 'success', Undergraduate: 'primary', Graduate: 'info', Noncredit: 'secondary',
};

function CourseBadges({ status }: { status: CourseStatus }) {
  return <span className={styles.badges}>
    <Badge bg={badgeColors[status]}>{status}</Badge>
    {status === 'Core' && <Badge bg={badgeColors.Undergraduate}>Undergraduate</Badge>}
  </span>;
}

function normalize(value: string) {
  return value.toLowerCase().replace(/\s+/g, '');
}

function isTimed(meeting: MeetingData): meeting is TimedMeeting {
  return meeting.startMin !== null && meeting.endMin !== null && meeting.startMin < meeting.endMin;
}

function overlaps(a: MeetingData, b: MeetingData) {
  if (!isTimed(a) || !isTimed(b) || a.startMin >= b.endMin || b.startMin >= a.endMin) return false;
  if (a.date && b.date) return a.date === b.date;
  return [...a.days].some((day) => b.days.includes(day));
}

function timeLabel(minutes: number) {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

function meetingLabel(meeting: MeetingData) {
  if (!isTimed(meeting)) return 'Online async';
  const when = meeting.date ?? days.filter(([day]) => meeting.days.includes(day)).map(([, name]) => name).join(' / ');
  return `${when} · ${timeLabel(meeting.startMin)}–${timeLabel(meeting.endMin)}`;
}

function SectionTimes({ section }: { section: Section }) {
  return section.meetings.length ? (
    <ul className={styles.times}>
      {section.meetings.map((meeting, index) => <li key={index}>{meetingLabel(meeting)}</li>)}
    </ul>
  ) : <small>Meeting time TBA</small>;
}

function Calendar({ selected, color }: { selected: Selection[]; color: (code: string) => CSSProperties }) {
  const meetings = selected.flatMap(({ code, section }) => section.meetings.filter(isTimed)
    .filter(({ date }) => !date).map((meeting) => ({ code, meeting })));
  const weekend = selected.some(({ section }) => section.meetings.some(({ days: meetingDays }) => /[SU]/.test(meetingDays)));
  const visibleDays = weekend ? days : days.slice(0, 5);
  const start = Math.floor(Math.min(8 * 60, ...meetings.map(({ meeting }) => meeting.startMin)) / 60);
  const end = Math.ceil(Math.max(17 * 60, ...meetings.map(({ meeting }) => meeting.endMin)) / 60);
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
              {meetings.filter(({ meeting }) => meeting.days.includes(day)).map(({ code, meeting }, index) => (
                <div key={index} className={styles.block}
                  style={{ ...color(code), top: `${(meeting.startMin - start * 60) / duration * 100}%`, height: `${(meeting.endMin - meeting.startMin) / duration * 100}%` }}
                  aria-label={`${code}, ${name}, ${timeLabel(meeting.startMin)} to ${timeLabel(meeting.endMin)}`}>
                  <strong>{code}</strong>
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

export default function ManualBuilder({ term, courses }: { term: string; courses: ManualCourse[] }) {
  const [group, setGroup] = useState<(typeof groups)[number]>('ICS');
  const [category, setCategory] = useState<(typeof categories)[number]>('All ICS');
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('');
  const [participation, setParticipation] = useState('');
  const [seatStatus, setSeatStatus] = useState('');
  const [crnQuery, setCrnQuery] = useState('');
  const [requirement, setRequirement] = useState('');
  const [changing, setChanging] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selection[]>([]);
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  const sectionTrigger = useRef<HTMLButtonElement>(null);
  const sectionClose = useRef<HTMLButtonElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const focusSaveAfterExit = useRef(false);

  const credits = selected.map(({ section }) => section.credits);
  const totalCredits = credits.every((value) => /^\d+(?:\.\d+)?$/.test(value))
    ? credits.reduce((total, value) => total + Number(value), 0)
    : null;

  const crns = selected.map(({ section }) => section.crn);
  const key = [...crns].sort().join(',');
  const leave = useScheduleLeaveWarning(crns.length > 0 && !saved.has(key));
  const groupCourses = courses.filter(({ code, sections }) => {
    if (group === 'ICS') return code.startsWith('ICS ');
    if (group === 'Other Courses') return !code.startsWith('ICS ');
    return sections.some(({ attributes }) => attributes.some((code) => Object.hasOwn(ATTRIBUTE_LABELS, code)));
  });
  const availableSections = courses.flatMap(({ sections }) => sections);
  const formats = [...new Set(availableSections.map(({ format }) => format))].sort();
  const seatStatuses = [...new Set(availableSections.map(({ status }) => status))].sort();
  const subjects = [...new Set(groupCourses.map(({ code }) => code.split(' ')[0]))].sort();
  const requirements = [...new Set(groupCourses.flatMap(({ sections }) => sections.flatMap(({ attributes }) => attributes)))]
    .filter((code) => Object.hasOwn(ATTRIBUTE_LABELS, code)).sort();
  const search = normalize(query);
  const matching = groupCourses.flatMap((item) => {
    const { code, title, status } = item;
    if (!normalize(code).includes(search) && !normalize(title).includes(search)) return [];
    if (group === 'ICS') {
      const matchesCategory = category === 'All ICS' || category === status
        || (status === 'Core' && category === 'Undergraduate');
      if (!matchesCategory) return [];
    }
    if (subject && !code.startsWith(subject + ' ')) return [];
    const sections = item.sections.filter((section) => (
      (!participation || section.format === participation)
      && (!seatStatus || section.status === seatStatus)
      && (!crnQuery || section.crn.startsWith(crnQuery))
      && (group !== 'Gen Eds' || (requirement ? section.attributes.includes(requirement)
        : section.attributes.some((code) => Object.hasOwn(ATTRIBUTE_LABELS, code))))
    ));
    return sections.length ? [{ ...item, sections }] : [];
  });
  const course = matching.find(({ code }) => code === active);
  const changeCourse = courses.find(({ code }) => code === changing);
  const shownCourseCode = course?.code;

  useEffect(() => {
    if (shownCourseCode) sectionClose.current?.focus({ preventScroll: true });
  }, [shownCourseCode]);

  function closeSections() {
    setActive(null);
    sectionTrigger.current?.focus({ preventScroll: true });
  }

  function conflictingCourse(code: string, section: Section) {
    return selected.find((other) => other.code !== code && section.meetings.some((meeting) => (
      other.section.meetings.some((existing) => overlaps(meeting, existing))
    )))?.code;
  }

  function color(code: string) {
    const hue = (148 + courses.findIndex((item) => item.code === code) * 137.508) % 360;
    return { '--course-fill': `hsl(${hue} 45% 91%)`, '--course-edge': `hsl(${hue} 48% 34%)` } as CSSProperties;
  }

  function sectionOptions(item: ManualCourse, inModal = false) {
    const current = selected.find(({ code }) => code === item.code)?.section;
    return [...item.sections].sort((a, b) => Number(b.crn === current?.crn) - Number(a.crn === current?.crn)).map((section) => {
      const isCurrent = current?.crn === section.crn;
      const conflict = conflictingCourse(item.code, section);
      return (
        <div key={section.crn} className={`${styles.section} ${isCurrent ? styles.courseColor : ''}`} style={color(item.code)}>
          <div>
            <strong>Section {section.number}</strong>
            <small>{section.crn} · {section.format} · {section.status}</small>
            {section.attributes.length > 0 && <small>{section.attributes.filter((code) => Object.hasOwn(ATTRIBUTE_LABELS, code)).join(' · ')}</small>}
            <SectionTimes section={section} />
            {conflict && <small className={styles.conflict}>Conflicts with {conflict}</small>}
          </div>
          <button type="button" className="btn btn-sm btn-outline-success" disabled={isCurrent || Boolean(conflict)}
            onClick={() => {
              setSelected((previous) => current
                ? previous.map((entry) => entry.code === item.code ? { code: item.code, section } : entry)
                : [...previous, { code: item.code, section }]);
              if (inModal) setChanging(null);
              else setActive(null);
            }}>
            {isCurrent ? 'Current section' : current ? 'Swap section' : 'Add section'}
          </button>
        </div>
      );
    });
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <span><Link href="/schedule-builder">Schedule Builder</Link> / Manual</span>
        <h1>Schedule Builder</h1>
      </header>

      <div className={styles.workspace}>
        <section className={`${styles.panel} ${styles.picker}`} aria-label="Course picker">
          <h2>Browse courses</h2>
          <div className={styles.controls} role="group" aria-label="Course group">
            {groups.map((label) => <button key={label} type="button" aria-pressed={group === label} onClick={() => {
              setGroup(label);
              setQuery('');
              setSubject('');
              setCrnQuery('');
              setRequirement('');
              setActive(null);
            }}>{label}</button>)}
          </div>
          <div className={styles.filters}>
            <div className={styles.requirementFilter}>
              <label htmlFor="manual-term">Term</label>
              <select id="manual-term" className="form-select" value={term} disabled>
                <option value={term}>{term}</option>
              </select>
              <small className="text-body-secondary">Only this term is published.</small>
            </div>
            <div>
              <label htmlFor="manual-participation">Participation</label>
              <select id="manual-participation" className="form-select" value={participation}
                onChange={(event) => setParticipation(event.target.value)}>
                <option value="">Any participation</option>
                {formats.map((format) => <option key={format}>{format}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="manual-seat-status">Seat status</label>
              <select id="manual-seat-status" className="form-select" value={seatStatus}
                onChange={(event) => setSeatStatus(event.target.value)}>
                <option value="">Any status</option>
                {seatStatuses.map((status) => <option key={status}>{status}</option>)}
              </select>
            </div>
          </div>
          {group === 'Other Courses' && (
            <p className={styles.catalogNote}>Browse published non-ICS sections, including MATH and CHEM.
              {' '}<a href={degreeCatalog} target="_blank" rel="noreferrer">UH Mānoa degree requirements</a>
            </p>
          )}
          <label htmlFor="manual-course-search">{group === 'ICS' ? 'Find an ICS course' : 'Find a course'}</label>
          <div className={styles.searchField}>
            <Search size={16} aria-hidden="true" />
            <input id="manual-course-search" className="form-control" type="search" placeholder="Course code or title"
              value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          {group === 'ICS' ? <div className={styles.controls} role="group" aria-label="ICS category">
            {categories.map((label) => (
              <button key={label} type="button" aria-pressed={category === label}
                onClick={() => setCategory(label)}>{label}</button>
            ))}
          </div> : (
            <div className={styles.filters}>
              <div>
                <label htmlFor="manual-subject">Department</label>
                <select id="manual-subject" className="form-select" value={subject} onChange={(event) => setSubject(event.target.value)}>
                  <option value="">All departments</option>
                  {subjects.map((code) => <option key={code}>{code}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="manual-crn">CRN</label>
                <input id="manual-crn" className="form-control" type="search" inputMode="numeric" maxLength={5}
                  value={crnQuery} onChange={(event) => setCrnQuery(event.target.value.replace(/\D/g, ''))} />
              </div>
              {group === 'Gen Eds' && (
                <div className={styles.requirementFilter}>
                  <label htmlFor="manual-requirement">Requirement</label>
                  <select id="manual-requirement" className="form-select" value={requirement} onChange={(event) => setRequirement(event.target.value)}>
                    <option value="">Any Gen Ed or Focus requirement</option>
                    {requirements.map((code) => <option key={code} value={code}>{code} · {ATTRIBUTE_LABELS[code]}</option>)}
                  </select>
                </div>
              )}
            </div>
          )}
          <ul className={styles.results} aria-label={`${group} search results`} tabIndex={0}>
            {matching.map((item) => (
              <li key={item.code}>
                <button type="button" aria-expanded={shownCourseCode === item.code} onClick={(event) => {
                  sectionTrigger.current = event.currentTarget;
                  setActive(item.code);
                }}
                  className={selected.some(({ code }) => code === item.code) ? styles.courseColor : undefined} style={color(item.code)}>
                  <strong>{item.code}</strong> · {item.title}
                  {group === 'ICS' && <CourseBadges status={item.status} />}
                </button>
              </li>
            ))}
          </ul>
          {!matching.length && <p>No courses match these filters in {term}.</p>}
          {course && (
            <aside key={course.code} className={styles.sectionDrawer} aria-labelledby="manual-sections-title"
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return;
                event.preventDefault();
                closeSections();
              }}>
              <div className={styles.drawerHeader}>
                <div>
                  <h2 id="manual-sections-title">{course.code} sections</h2>
                  <p>{course.title}</p>
                </div>
                <button ref={sectionClose} type="button" className="btn btn-outline-secondary btn-sm"
                  onClick={closeSections}>Close</button>
              </div>
              <div className={styles.sections}>{sectionOptions(course)}</div>
            </aside>
          )}
        </section>

        <section className={styles.panel} aria-label="Schedule preview">
          <div className={styles.planHeader}>
            <div className={styles.summary}>
              <h2>Weekly calendar</h2>
              <p aria-live="polite">
                {term} · {selected.length} {selected.length === 1 ? 'section' : 'sections'} selected
                {totalCredits !== null && ` · ${totalCredits} ${totalCredits === 1 ? 'credit' : 'credits'}`}
              </p>
            </div>
            <div className={styles.saveArea}>
              <ScheduleSave key={key} term={term} crns={crns} disabled={!crns.length} buttonRef={saveButton} reveal="beside"
                onSaved={() => setSaved((previous) => new Set(previous).add(key))} />
            </div>
          </div>
          <div aria-live="polite" style={{ display: 'contents' }}>
            {totalCredits !== null && totalCredits > 19 && (
              <p className="alert alert-warning">
                <strong>Credit overload approval required.</strong>{' '}
                UH Mānoa undergraduates need approval from their college advising office to register for more than 19 credits in one semester.{' '}
                <a href="https://manoa.hawaii.edu/natsci/sasc/students/forms.php" target="_blank" rel="noreferrer">
                  Request a credit overload
                </a>
              </p>
            )}
          </div>
          <Calendar selected={selected} color={color} />
          <h2>Selected sections</h2>
          {!selected.length && <p>Choose a section to start your schedule.</p>}
          <div className={styles.selectedRows}>
            {selected.map(({ code, section }) => (
              <div className={`${styles.section} ${styles.courseColor}`} style={color(code)} key={code}>
                <div>
                  <strong>{code} · Section {section.number}</strong>
                  <small>{section.credits} credits</small>
                  <SectionTimes section={section} />
                </div>
                <div className={styles.controls}>
                  <button type="button" className={styles.changeAction} aria-label={`Change ${code}`} onClick={() => setChanging(code)}>Change</button>
                  <button type="button" className={styles.removeAction} aria-label={`Remove ${code}`}
                    onClick={() => setSelected((previous) => previous.filter((item) => item.code !== code))}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <Modal show={Boolean(changeCourse)} onHide={() => setChanging(null)} centered scrollable aria-labelledby="manual-change-title">
        <Modal.Header closeButton>
          <Modal.Title id="manual-change-title">Change {changeCourse?.code} section</Modal.Title>
        </Modal.Header>
        <Modal.Body className={styles.sections}>{changeCourse && sectionOptions(changeCourse, true)}</Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" onClick={() => setChanging(null)}>Cancel</button>
        </Modal.Footer>
      </Modal>

      <Modal show={leave.show} onHide={leave.stay} centered aria-labelledby="manual-leave-title"
        onExited={() => {
          if (!focusSaveAfterExit.current) return;
          focusSaveAfterExit.current = false;
          saveButton.current?.click();
        }}>
        <Modal.Header closeButton><Modal.Title id="manual-leave-title">Leave without saving?</Modal.Title></Modal.Header>
        <Modal.Body>Your selected sections will be cleared when you leave.</Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" onClick={leave.leave}>Leave Builder</button>
          <button type="button" className="btn btn-success" onClick={() => {
            focusSaveAfterExit.current = true;
            leave.stay();
          }}>Stay and save</button>
        </Modal.Footer>
      </Modal>
    </main>
  );
}
