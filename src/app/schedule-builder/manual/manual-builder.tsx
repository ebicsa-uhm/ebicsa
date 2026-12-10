'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Badge, Modal } from 'react-bootstrap';
import { ExclamationTriangleFill, InfoCircle, Search, StarFill } from 'react-bootstrap-icons';
import { ATTRIBUTE_LABELS } from '@/data/attributeLabels';
import { genEdDesignations } from '@/lib/schedule-gen-ed';
import type { CourseStatus } from '@/data/icsCourses';
import type { SchedulePlanYear } from '@/lib/schedule-builder';
import type { SamplePlan } from '@/lib/schedule-plan';
import { readPrerequisiteDraft, type PrerequisiteDraft } from '@/lib/schedule-prerequisite-confirmations';
import type { MeetingData } from '@/lib/parse-meetings';
import PlanYearPicker from '../plan-year-picker';
import { scheduleDraftHref } from '../schedule-draft';
import { formatScheduleTime as timeLabel, scheduleCourseColor } from '../schedule-presentation';
import ScheduleSave from '../schedule-save';
import { useScheduleLeaveWarning } from '../use-schedule-leave-warning';
import builderStyles from '../schedule-builder.module.css';
import styles from './manual-builder.module.css';

type Section = {
  crn: string;
  number: string;
  credits: string;
  format: string;
  status: string;
  meetings: MeetingData[];
  attributes: string[];
  prerequisite?: {
    text: string;
    verified: boolean;
    recorded: { code: string; grade: string | null }[];
  };
};

export type ManualCourse = {
  code: string;
  title: string;
  status: CourseStatus;
  degreeCourse: boolean;
  requirement: boolean;
  completed: boolean;
  recommendedYears: SchedulePlanYear[];
  genEdTags: string[];
  sections: Section[];
};

export type Selection = { code: string; section: Section };
type TimedMeeting = MeetingData & { startMin: number; endMin: number };

const days = [
  ['M', 'Mon'], ['T', 'Tue'], ['W', 'Wed'], ['R', 'Thu'], ['F', 'Fri'], ['S', 'Sat'], ['U', 'Sun'],
] as const;
const categories = ['All ICS', 'Core', 'Undergraduate', 'Graduate'] as const;
const groups = ['ICS', 'Requirements', 'Gen Eds', 'All Courses'] as const;
const badgeColors: Record<CourseStatus, string> = {
  Core: 'success', Undergraduate: 'primary', Graduate: 'info', Noncredit: 'secondary',
};

function CourseBadges({ status }: { status: CourseStatus }) {
  return <span className={styles.badges}>
    <Badge bg={badgeColors[status]}>{status}</Badge>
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

function Calendar({ selected, color }: { selected: Selection[]; color: (code: string) => CSSProperties | undefined }) {
  const meetings = selected.flatMap(({ code, section }) => section.meetings.filter(isTimed)
    .filter(({ date }) => !date).map((meeting) => ({ code, meeting })));
  const visibleDays = days.filter(([day], index) => index < 5 || meetings.some(({ meeting }) => meeting.days.includes(day)));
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

export default function ManualBuilder({
  term, courses, degreeCatalog, planName, initialYear, samplePlan, planSource, completedPlanCourses,
  initialSelection, initiallySaved, draftNotice, prerequisiteDraft,
}: {
  term: string;
  degreeCatalog: string;
  planName: string;
  initialYear: SchedulePlanYear;
  samplePlan: SamplePlan;
  completedPlanCourses: string[];
  planSource: string;
  courses: ManualCourse[];
  initialSelection: Selection[];
  initiallySaved: boolean;
  draftNotice: string;
  prerequisiteDraft?: PrerequisiteDraft;
}) {
  const router = useRouter();
  const [chosenYear, setChosenYear] = useState<SchedulePlanYear | null>(null);
  const planYear = chosenYear ?? initialYear;
  const [showPlan, setShowPlan] = useState(false);
  const [prerequisiteDialog, setPrerequisiteDialog] = useState<{ code: string; crn?: string; retake?: boolean } | null>(null);
  const [profileOpened, setProfileOpened] = useState(false);
  const [group, setGroup] = useState<(typeof groups)[number]>('ICS');
  const [category, setCategory] = useState<(typeof categories)[number]>('All ICS');
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('');
  const [format, setFormat] = useState('');
  const [seatStatus, setSeatStatus] = useState('');
  const [crnQuery, setCrnQuery] = useState('');
  const [designation, setDesignation] = useState('');
  const [changing, setChanging] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selection[]>(initialSelection);
  const [saved, setSaved] = useState(() => new Set(initiallySaved
    ? [initialSelection.map(({ section }) => section.crn).sort().join(',')] : []));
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
  const visibleGroups = planYear === 'graduate' ? groups.filter((label) => label === 'ICS' || label === 'All Courses') : groups;
  const groupCourses = courses.filter(({ code, status, degreeCourse, requirement, genEdTags }) => {
    const isIcs = code.startsWith('ICS ');
    if (group === 'ICS') return isIcs && (planYear !== 'graduate' || status === 'Graduate');
    if (group === 'Requirements') return requirement;
    if (group === 'Gen Eds') return !isIcs && !degreeCourse && genEdTags.length > 0;
    return true;
  });
  const availableSections = courses.flatMap(({ sections }) => sections);
  const formats = [...new Set(availableSections.map(({ format }) => format))].sort();
  const seatStatuses = [...new Set(availableSections.map(({ status }) => status))].sort();
  const subjects = [...new Set(groupCourses.map(({ code }) => code.split(' ')[0]))].sort();
  const designations = new Set(groupCourses.flatMap(({ genEdTags }) => genEdTags));
  const search = normalize(query);
  const recommendedForYear = ({ recommendedYears }: ManualCourse) => planYear !== 'graduate' && recommendedYears.includes(planYear);
  const matching = groupCourses.flatMap((item) => {
    const { code, title, status } = item;
    if (!normalize(code).includes(search) && !normalize(title).includes(search)) return [];
    if (group === 'ICS' && planYear !== 'graduate') {
      if (category !== 'All ICS' && category !== status) return [];
    }
    if (subject && !code.startsWith(subject + ' ')) return [];
    if (group === 'Gen Eds' && designation && !item.genEdTags.includes(designation)) return [];
    const sections = item.sections.filter((section) => (
      (!format || section.format === format)
      && (!seatStatus || section.status === seatStatus)
      && (!crnQuery || section.crn.startsWith(crnQuery))
      && (group !== 'Gen Eds' || (designation ? section.attributes.includes(designation) : section.attributes.length > 0))
    ));
    const browseUnavailable = !format && !seatStatus && !crnQuery;
    return sections.length || browseUnavailable ? [{ ...item, sections }] : [];
  }).sort((a, b) => (
    Number(a.completed) - Number(b.completed) || Number(recommendedForYear(b)) - Number(recommendedForYear(a))
  ));
  const course = matching.find(({ code }) => code === active);
  const changeCourse = courses.find(({ code }) => code === changing);
  const reviewedCourse = courses.find(({ code }) => code === prerequisiteDialog?.code);
  const reviewedSection = reviewedCourse?.sections.find(({ crn }) => crn === prerequisiteDialog?.crn);
  const reviewedSections = reviewedSection ? [reviewedSection] : reviewedCourse?.sections ?? [];
  const prerequisiteTexts = [...new Set(reviewedSections.flatMap(({ prerequisite }) => prerequisite ? [prerequisite.text] : []))];
  const recordedPrerequisites = new Map(reviewedSections.flatMap(({ prerequisite }) => (
    prerequisite?.recorded.map(({ code, grade }) => [code, grade] as const) ?? []
  )));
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

  const selectedIndices = new Map(selected.map(({ code }, index) => [code, index]));

  function color(code: string) {
    const index = selectedIndices.get(code);
    return index === undefined ? undefined : scheduleCourseColor(index);
  }

  function closePrerequisites() {
    setPrerequisiteDialog(null);
    setProfileOpened(false);
  }

  function selectSection(code: string, section: Section) {
    setSelected((previous) => previous.some((entry) => entry.code === code)
      ? previous.map((entry) => entry.code === code ? { code, section } : entry)
      : [...previous, { code, section }]);
    closePrerequisites();
    setChanging(null);
    setActive(null);
  }

  function sectionOptions(item: ManualCourse) {
    const current = selected.find(({ code }) => code === item.code)?.section;
    return [...item.sections].sort((a, b) => Number(b.crn === current?.crn) - Number(a.crn === current?.crn)).map((section) => {
      const isCurrent = current?.crn === section.crn;
      const conflict = conflictingCourse(item.code, section);
      return (
        <div key={section.crn} className={`${styles.section} ${isCurrent ? styles.courseColor : ''}`} style={color(item.code)}>
          <div>
            <strong>Section {section.number}</strong>
            <small>{section.crn} · {section.format} · {section.status}</small>
            {section.attributes.length > 0 && <small>{section.attributes.join(' · ')}</small>}
            <SectionTimes section={section} />
            {section.prerequisite?.verified === false && <small className={styles.conflict}>Check prerequisites</small>}
            {conflict && <small className={styles.conflict}>Conflicts with {conflict}</small>}
          </div>
          <button type="button" className="btn btn-sm btn-outline-success" disabled={isCurrent || Boolean(conflict)}
            onClick={() => {
              const retake = !current && item.completed;
              const confirmedInDraft = section.prerequisite?.verified === false && prerequisiteDraft
                && readPrerequisiteDraft(prerequisiteDraft).some(({ crn }) => crn === section.crn);
              if (retake || (section.prerequisite?.verified === false && !confirmedInDraft)) {
                setPrerequisiteDialog({ code: item.code, crn: section.crn, retake });
              } else {
                selectSection(item.code, section);
              }
            }}>
            {isCurrent ? 'Current section' : current ? 'Swap section' : 'Add section'}
          </button>
        </div>
      );
    });
  }

  return (
    <main className={`${styles.page} ${styles.manualPage}`}>
      <header className={styles.header}>
        <div className={styles.planHeader}>
          <div>
            <div className={styles.manualHeading}>
              <h1>Schedule Builder</h1>
              <span className={styles.manualBadge}>Manual</span>
            </div>
            <p className={styles.headerDescription}>Browse the full catalog and choose the exact sections you want on your calendar.</p>
          </div>
          <button type="button" className="btn btn-outline-success"
            onClick={() => router.push(scheduleDraftHref('generator', crns, prerequisiteDraft?.token, planYear))}>
            Back to Generator
          </button>
        </div>
      </header>

      <div className={styles.workspace}>
        <section className={`${styles.panel} ${styles.picker}`} aria-label="Course picker">
          <div className={styles.summary}>
            <h2>Pick my own sections</h2>
            <p>{term} · {planName}</p>
          </div>
          <PlanYearPicker year={planYear} samplePlan={samplePlan} planSource={planSource}
            completedPlanCourses={completedPlanCourses} open={showPlan}
            onYearChange={(year) => {
              setChosenYear(year);
              setActive(null);
              if (year === 'graduate') {
                setGroup('ICS');
                setSubject('');
                setCrnQuery('');
              }
            }} onOpenChange={(open) => {
              setShowPlan(open);
              if (open) setActive(null);
            }} />
          <div className={`${styles.controls} ${builderStyles.courseGroups}`} role="group" aria-label="Course group">
            {visibleGroups.map((label) => <button key={label} type="button" data-group={label} aria-pressed={group === label} onClick={() => {
              setGroup(label);
              setSubject('');
              setCrnQuery('');
              setActive(null);
            }}>{label}</button>)}
          </div>
          <div className={styles.filters}>
            <div>
              <label htmlFor="manual-format">Class format</label>
              <select id="manual-format" className="form-select" value={format} onChange={(event) => setFormat(event.target.value)}>
                <option value="">Any format</option>
                {formats.map((value) => <option key={value} value={value}>{value === 'In-Person' ? 'In person' : value}</option>)}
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
          {group === 'Requirements' && <p className={builderStyles.requirementNotice}>
            <a href={degreeCatalog} target="_blank" rel="noreferrer">UH Mānoa degree requirements</a>
          </p>}
          <label htmlFor="manual-course-search">Find a course</label>
          <div className={styles.searchField}>
            <Search size={16} aria-hidden="true" />
            <input id="manual-course-search" className="form-control" type="search" placeholder="Search courses"
              value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          {group === 'ICS' ? (planYear !== 'graduate' && <div className={styles.controls} role="group" aria-label="ICS category">
            {categories.map((label) => (
              <button key={label} type="button" aria-pressed={category === label}
                onClick={() => setCategory(label)}>{label}</button>
            ))}
          </div>) : (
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
                <label className={`${styles.requirementFilter} ${builderStyles.designationPicker}`}>Designation
                  <select className="form-select" value={designation} onChange={(event) => setDesignation(event.target.value)}>
                    <option value="">All designations</option>
                    {genEdDesignations.filter((code) => designations.has(code)).map((code) => (
                      <option key={code} value={code}>{code} · {ATTRIBUTE_LABELS[code]}</option>
                    ))}
                  </select>
                  <span className="small text-muted" aria-live="polite">{matching.length} courses · Designations vary by section</span>
                </label>
              )}
            </div>
          )}
          {matching.length > 0 ? <ul className={`${styles.results} ${builderStyles.suggestions}`} aria-label={`${group} search results`} tabIndex={0}>
            {matching.map((item) => {
              const tags = group === 'Gen Eds'
                ? item.genEdTags
                : group === 'Requirements' ? [item.code.split(' ')[0]] : [];
              const isIcs = item.code.startsWith('ICS ');
              return <li key={item.code}>
                <div className={`${builderStyles.degreeCourseCard} ${styles.manualCourseCard} ${selectedIndices.has(item.code) ? styles.courseColor : ''}`}
                  data-group={group} data-completed={item.completed} style={color(item.code)}
                  onClick={(event) => {
                    const trigger = event.currentTarget.querySelector<HTMLButtonElement>('button[aria-expanded]');
                    const clickedButton = event.target instanceof Element ? event.target.closest('button') : null;
                    if (clickedButton && clickedButton !== trigger) return;
                    sectionTrigger.current = trigger;
                    setShowPlan(false);
                    setActive(item.code);
                  }}>
                  <button type="button" className={styles.manualCourseTitle} aria-expanded={shownCourseCode === item.code}>
                    <strong>{item.code}</strong> · {item.title}
                    {isIcs && <CourseBadges status={item.status} />}
                    {tags.length > 0 && <span className={styles.badges}>{tags.map((tag) => (
                      <span key={tag} className={builderStyles.courseTag} title={group === 'Gen Eds' ? ATTRIBUTE_LABELS[tag] : undefined}>{tag}</span>
                    ))}</span>}
                  </button>
                  {item.completed && <small className="d-block fw-semibold">Completed in My Profile</small>}
                  {recommendedForYear(item) && <span className={builderStyles.recommendedBadge}>
                    <StarFill aria-hidden="true" /> Recommended for Year {planYear}
                  </span>}
                  {(isIcs || item.requirement || item.sections.some(({ prerequisite }) => prerequisite)) && (
                    <div className={`${styles.controls} ${builderStyles.degreeCourseActions}`}>
                      <button type="button" aria-label={`Prerequisites for ${item.code}`}
                        onClick={() => setPrerequisiteDialog({ code: item.code })}>
                        <InfoCircle aria-hidden="true" /> Prerequisites
                      </button>
                    </div>
                  )}
                </div>
              </li>;
            })}
          </ul> : <p role="status" className={styles.catalogNote}>No matching courses.</p>}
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
              <div className={styles.sections}>
                {course.sections.length ? sectionOptions(course) : <p className="small">No selectable sections for {term}.</p>}
              </div>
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
              <ScheduleSave key={key} term={term} crns={crns} disabled={!crns.length} buttonRef={saveButton} reveal="beside" prerequisiteDraft={prerequisiteDraft}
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
          {draftNotice && <p className="alert alert-warning" role="alert">{draftNotice}</p>}
          {initiallySaved && <p className={styles.catalogNote}>Save your changes as a new schedule when you’re ready.</p>}
          <Calendar selected={selected} color={color} />
          <h2>Selected sections</h2>
          {!selected.length && <p className="small text-muted">No sections yet.</p>}
          <div className={styles.selectedRows}>
            {selected.map(({ code, section }) => (
              <div className={`${styles.section} ${styles.courseColor}`} style={color(code)} key={code}>
                <div>
                  <strong>{code} · Section {section.number}</strong>
                  <small>{section.crn} · {section.format} · {section.credits} credits</small>
                  {section.attributes.length > 0 && <small>{section.attributes.join(' · ')}</small>}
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

      <Modal show={Boolean(changeCourse || reviewedCourse)} centered scrollable aria-labelledby="manual-section-modal-title"
        onHide={() => prerequisiteDialog ? closePrerequisites() : setChanging(null)}>
        {reviewedCourse ? <>
          <Modal.Header closeButton>
            <Modal.Title id="manual-section-modal-title">
              {prerequisiteDialog?.retake ? `Retake ${reviewedCourse.code}?` : `${reviewedCourse.code} prerequisites`}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {prerequisiteDialog?.retake && <p>My Profile already lists this course as completed. Add it to this schedule again?</p>}
            {reviewedSection?.prerequisite?.verified === false && <p className="alert alert-warning">
              <ExclamationTriangleFill className="me-2" aria-hidden="true" />
              My Profile doesn’t verify the prerequisites for this section. Check STAR before registering.
            </p>}
            {prerequisiteTexts.length ? <ul>{prerequisiteTexts.map((text) => <li key={text}>{text}</li>)}</ul>
              : !reviewedSection && <p>Prerequisites are unavailable in this catalog snapshot.</p>}
            {recordedPrerequisites.size > 0 && <>
              <p className="mb-1 fw-semibold">Recorded in My Profile</p>
              <ul>{[...recordedPrerequisites].map(([code, grade]) => (
                <li key={code}>{code} ({grade ?? 'no grade recorded'})</li>
              ))}</ul>
            </>}
            {(!reviewedSection || prerequisiteTexts.length > 0) && <>
              <p>Want to update your completed courses? Go to{' '}
                <Link href="/profile" target="_blank" rel="noopener" onClick={() => setProfileOpened(true)}>My Profile</Link>.
              </p>
              {profileOpened && <button type="button" className="btn btn-link p-0" onClick={() => router.refresh()}>
                Refresh completed courses
              </button>}
            </>}
          </Modal.Body>
          <Modal.Footer>
            <button type="button" className="btn btn-outline-secondary" onClick={closePrerequisites}>
              {reviewedSection ? 'Cancel' : 'Close'}
            </button>
            {reviewedSection && <button type="button"
              className={`btn ${reviewedSection.prerequisite?.verified === false ? 'btn-warning' : 'btn-success'}`}
              onClick={() => selectSection(reviewedCourse.code, reviewedSection)}>
              {reviewedSection.prerequisite?.verified === false ? 'Add anyway'
                : prerequisiteDialog?.retake ? 'Add retake' : 'Add section'}
            </button>}
          </Modal.Footer>
        </> : <>
          <Modal.Header closeButton>
            <Modal.Title id="manual-section-modal-title">Change {changeCourse?.code} section</Modal.Title>
          </Modal.Header>
          <Modal.Body className={styles.sections}>{changeCourse && sectionOptions(changeCourse)}</Modal.Body>
          <Modal.Footer>
            <button type="button" className="btn btn-outline-secondary" onClick={() => setChanging(null)}>Cancel</button>
          </Modal.Footer>
        </>}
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
