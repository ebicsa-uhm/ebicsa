'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Badge, Modal } from 'react-bootstrap';
import { ArrowLeftRight, ExclamationTriangleFill, InfoCircle, Search, StarFill, XLg } from 'react-bootstrap-icons';
import { ATTRIBUTE_LABELS } from '@/data/attributeLabels';
import { genEdDesignations } from '@/lib/schedule-gen-ed';
import type { CourseStatus } from '@/data/icsCourses';
import type { SchedulePlanYear } from '@/lib/schedule-builder';
import type { SamplePlan } from '@/lib/schedule-plan';
import type { RequirementProgress } from '@/lib/multi-course-requirements';
import { readPrerequisiteDraft, type PrerequisiteDraft } from '@/lib/schedule-prerequisite-confirmations';
import type { MeetingData } from '@/lib/parse-meetings';
import PlanYearPicker from '../plan-year-picker';
import SectionRow from '../section-row';
import { addPreferredCodes, scheduleDraftHref } from '../schedule-draft';
import { formatScheduleTime as timeLabel, scheduleCourseColor } from '../schedule-presentation';
import ScheduleCalendar from '../schedule-calendar';
import ScheduleSave from '../schedule-save';
import { useScheduleLeaveWarning } from '../use-schedule-leave-warning';
import { prefetchBuilder, slideToBuilder, useRevealOnce } from '../builder-slide';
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

function Calendar({ selected, color, leaving }: { selected: Selection[]; color: (code: string) => CSSProperties | undefined; leaving: string | null }) {
  const meetings = selected.flatMap(({ code, section }) => section.meetings.filter(isTimed)
    .filter(({ date }) => !date).map(({ days, startMin, endMin }) => ({ code, days, startMin, endMin })));
  return <ScheduleCalendar meetings={meetings} color={color} emphasis={(code) => code === leaving ? 'leaving' : undefined} />;
}

export default function ManualBuilder({
  term, courses, degreeCatalog, planName, initialYear, samplePlan, planSource, completedPlanCourses, requirements, completedDesignations,
  initialSelection, initiallySaved, draftNotice, prerequisiteDraft,
}: {
  term: string;
  degreeCatalog: string;
  planName: string;
  initialYear: SchedulePlanYear;
  samplePlan: SamplePlan;
  completedPlanCourses: string[];
  requirements: RequirementProgress[];
  completedDesignations: Record<string, string[]>;
  planSource: string;
  courses: ManualCourse[];
  initialSelection: Selection[];
  initiallySaved: boolean;
  draftNotice: string;
  prerequisiteDraft?: PrerequisiteDraft;
}) {
  const router = useRouter();
  useRevealOnce();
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
  const [availableOnly, setAvailableOnly] = useState(false);
  const [crnQuery, setCrnQuery] = useState('');
  const [designation, setDesignation] = useState('');
  const [changing, setChanging] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [openSection, setOpenSection] = useState<string | null>(null);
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

  // A class fading out is already gone, so leaving mid-fade doesn't carry it along.
  const crns = selected.filter(({ code }) => code !== leaving).map(({ section }) => section.crn);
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
      // Open or no seat data; Closed, Full and Waitlist sections can't be enrolled in directly.
      && (!availableOnly || section.status === 'Open' || section.status === 'Unknown')
      && (!crnQuery || section.crn.startsWith(crnQuery))
      && (group !== 'Gen Eds' || (designation ? section.attributes.includes(designation) : section.attributes.length > 0))
    ));
    const browseUnavailable = !format && !seatStatus && !crnQuery && !availableOnly;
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

  // Fade the row and its calendar blocks out, then drop the course.
  function removeSelection(code: string) {
    const remove = () => {
      setSelected((previous) => previous.filter((item) => item.code !== code));
      setLeaving(null);
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return remove();
    setLeaving(code);
    setTimeout(remove, 180);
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
        <div key={section.crn} className={builderStyles.swapOption} data-current={isCurrent} style={color(item.code)}>
          <div>
            <strong>Section {section.number}</strong>
            <small>{section.crn} · {section.format} · {section.status}</small>
            {section.attributes.length > 0 && <small>{section.attributes.join(' · ')}</small>}
            <SectionTimes section={section} />
            {section.prerequisite?.verified === false && <small className={styles.conflict}>Check prerequisites</small>}
            {conflict && <small className={styles.conflict} data-clash="true">Conflicts with {conflict}</small>}
          </div>
          <button type="button" className={`btn btn-sm ${builderStyles.noticeButton}`} disabled={isCurrent || Boolean(conflict)}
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
          </div>
          <button type="button" className="btn btn-outline-success"
            onPointerEnter={() => prefetchBuilder(router, scheduleDraftHref('generator', crns, prerequisiteDraft?.token, planYear))}
            onFocus={() => prefetchBuilder(router, scheduleDraftHref('generator', crns, prerequisiteDraft?.token, planYear))}
            onClick={() => {
              addPreferredCodes(selected.map(({ code }) => code));
              slideToBuilder(router, scheduleDraftHref('generator', crns, prerequisiteDraft?.token, planYear), 'back');
            }}>
            Back to Generator
          </button>
        </div>
        {initialSelection.length > 0 && <p className={styles.editingBanner} role="note">
          <strong>Editing your generated schedule.</strong> Swap sections, remove classes or add more, then save.
        </p>}
      </header>

      <div className={styles.workspace}>
        <section className={`${styles.panel} ${styles.picker}`} aria-label="Course picker">
          <div className={styles.summary}>
            <h2 className={builderStyles.calendarHeading}>Pick my own sections
              <span className={`${builderStyles.manualInfo} ${builderStyles.manualHint}`}>
                <button type="button" className={builderStyles.manualHintButton} aria-describedby="manual-info"
                  aria-label="About Manual Builder">
                  <InfoCircle size={16} aria-hidden="true" />
                </button>
                <span id="manual-info" role="tooltip" className={`${builderStyles.manualTooltip} ${builderStyles.buildTip}`}>
                  Browse the full catalog and choose the exact sections you want on your calendar.
                </span>
              </span>
            </h2>
            <p>{term} · {planName}</p>
          </div>
          <PlanYearPicker year={planYear} samplePlan={samplePlan} planSource={planSource}
            completedPlanCourses={completedPlanCourses} requirements={requirements} designations={completedDesignations} inProgressPlanCourses={selected.map(({ code }) => code)} open={showPlan}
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
          {group === 'Requirements' && <p className={builderStyles.requirementNotice}>
            <a href={degreeCatalog} target="_blank" rel="noreferrer">UH Mānoa degree requirements</a>
          </p>}
          <label htmlFor="manual-course-search">Find a course</label>
          <div className={styles.searchField}>
            <Search size={16} aria-hidden="true" />
            <input id="manual-course-search" className="form-control" type="search" placeholder="Search courses"
              value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          {group === 'ICS' && planYear !== 'graduate' && <div className={styles.controls} role="group" aria-label="ICS category">
            {categories.map((label) => (
              <button key={label} type="button" aria-pressed={category === label}
                onClick={() => setCategory(label)}>{label}</button>
            ))}
          </div>}
          <details className={builderStyles.preferenceDetails}>
            <summary>
              <span>Filters</span>
              <small>{[format || 'Any format', seatStatus || 'Any status', availableOnly && 'Available only', group !== 'ICS' && subject, group !== 'ICS' && crnQuery && `CRN ${crnQuery}`,
                group === 'Gen Eds' && designation].filter(Boolean).join(' · ')}</small>
            </summary>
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
            <label className="d-block mt-2 text-nowrap" style={{ fontSize: '0.8rem' }}>
              <input type="checkbox" className={`${builderStyles.scheduleCheckbox} me-1`} checked={availableOnly}
                onChange={(event) => setAvailableOnly(event.target.checked)} />
              Available only (hide closed, full and waitlist sections)
            </label>
            {group !== 'ICS' && (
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
          </details>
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
                  <div className={builderStyles.resultLine}>
                    <button type="button" className={styles.manualCourseTitle} aria-expanded={shownCourseCode === item.code}>
                      <strong>{item.code}</strong> · {item.title}
                      {isIcs && <CourseBadges status={item.status} />}
                      {tags.length > 0 && <span className={styles.badges}>{tags.map((tag) => (
                        <span key={tag} className={builderStyles.courseTag} title={group === 'Gen Eds' ? ATTRIBUTE_LABELS[tag] : undefined}>{tag}</span>
                      ))}</span>}
                    </button>
                    <span className={builderStyles.resultIcons}>
                      {(isIcs || item.requirement || item.sections.some(({ prerequisite }) => prerequisite)) && (
                        <button type="button" className={builderStyles.iconAction} aria-label={`Prerequisites for ${item.code}`} title="Prerequisites"
                          onClick={() => setPrerequisiteDialog({ code: item.code })}>
                          <InfoCircle aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </div>
                  {item.completed && <small className="d-block fw-semibold">Already completed</small>}
                  {recommendedForYear(item) && <span className={builderStyles.recommendedBadge}>
                    <StarFill aria-hidden="true" /> Recommended for Year {planYear}
                  </span>}
                  <small className="d-block">{item.sections.length > 0
                    ? `${item.sections.length} open ${item.sections.length === 1 ? 'section' : 'sections'}` : 'No open sections'}</small>
                </div>
              </li>;
            })}
          </ul> : <p role="status" className={builderStyles.stateNote} data-kind="empty">No matching courses.</p>}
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
                {course.sections.length ? sectionOptions(course) : <p className={builderStyles.stateNote} data-kind="empty">No selectable sections for {term}.</p>}
              </div>
            </aside>
          )}
        </section>

        <section className={styles.panel} aria-label="Schedule preview">
          <div className={styles.planHeader}>
            <div className={styles.summary}>
              <h2>Weekly calendar</h2>
              <div className={styles.summaryMeta}>
                <p>{term} · {selected.length} {selected.length === 1 ? 'section' : 'sections'} selected</p>
                {totalCredits !== null && <span className={styles.creditsBadge} aria-live="polite">{totalCredits} {totalCredits === 1 ? 'credit' : 'credits'}</span>}
              </div>
            </div>
            <div className={styles.saveArea}>
              <ScheduleSave key={key} term={term} crns={crns} disabled={!crns.length} buttonRef={saveButton} reveal="beside" prerequisiteDraft={prerequisiteDraft}
                onSaved={() => setSaved((previous) => new Set(previous).add(key))} />
            </div>
          </div>
          <div aria-live="polite" style={{ display: 'contents' }}>
            {totalCredits !== null && totalCredits > 19 && (
              <p className={builderStyles.stateNote} data-kind="warn">
                <strong>Credit overload approval required.</strong>{' '}
                UH Mānoa undergraduates need approval from their college advising office to register for more than 19 credits in one semester.{' '}
                <a href="https://manoa.hawaii.edu/natsci/sasc/students/forms.php" target="_blank" rel="noreferrer">
                  Request a credit overload
                </a>
              </p>
            )}
          </div>
          {draftNotice && <p className={builderStyles.stateNote} data-kind="warn" role="alert">{draftNotice}</p>}
          {initiallySaved && <p className={styles.catalogNote}>Save your changes as a new schedule when you’re ready.</p>}
          <Calendar selected={selected} color={color} leaving={leaving} />
          {selected.length > 0 && <>
            <h2>Selected sections</h2>
            <ul className={builderStyles.sectionRows}>
              {selected.map(({ code, section }) => (
                <SectionRow key={`${code}-${section.crn}`} code={code} leaving={leaving === code} title={courses.find((item) => item.code === code)?.title ?? code}
                  heading={`${code} · Section ${section.number}`} credits={section.credits} color={color(code)}
                  time={section.meetings[0] ? meetingLabel(section.meetings[0]).replace(' · ', ' ') : 'TBA'}
                  open={openSection === code} onToggle={() => setOpenSection(openSection === code ? null : code)}
                  actions={<>
                    <button type="button" className={builderStyles.iconAction} aria-label={`Change ${code}`} title="Change section" onClick={() => setChanging(code)}>
                      <ArrowLeftRight aria-hidden="true" />
                    </button>
                    <button type="button" className={builderStyles.iconAction} data-danger="true" aria-label={`Remove ${code}`} title="Remove"
                      disabled={leaving === code} onClick={() => removeSelection(code)}>
                      <XLg aria-hidden="true" />
                    </button>
                  </>}>
                  <dl className={builderStyles.sectionFacts}>
                    <dt>CRN</dt><dd>{section.crn}</dd>
                    <dt>Format</dt><dd>{section.format}</dd>
                    <dt>Credits</dt><dd>{section.credits}</dd>
                    <dt>Meets</dt><dd><SectionTimes section={section} /></dd>
                    {section.attributes.length > 0 && <><dt>Tags</dt><dd>{section.attributes.join(' · ')}</dd></>}
                  </dl>
                </SectionRow>
              ))}
            </ul>
          </>}
        </section>
      </div>

      <Modal show={Boolean(changeCourse || reviewedCourse)} centered scrollable aria-labelledby="manual-section-modal-title"
        className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`} dialogClassName={builderStyles.noticeWide}
        onHide={() => prerequisiteDialog ? closePrerequisites() : setChanging(null)}>
        {reviewedCourse ? <>
          <Modal.Header closeButton className={builderStyles.noticeHeader}>
            <Modal.Title as="h2" id="manual-section-modal-title" className={builderStyles.noticeTitle}>
              {prerequisiteDialog?.retake ? `Retake ${reviewedCourse.code}?` : `${reviewedCourse.code} prerequisites`}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body className={builderStyles.noticeBody}>
            {prerequisiteDialog?.retake && <p className={builderStyles.noticeCallout} data-kind="ok">
              My Profile already lists this course as completed. Add it to this schedule again?
            </p>}
            {reviewedSection?.prerequisite?.verified === false && <p className={builderStyles.noticeCallout} data-kind="warn" role="alert">
              <ExclamationTriangleFill className="me-2" aria-hidden="true" />
              My Profile doesn’t verify the prerequisites for this section. Check STAR before registering.
            </p>}
            {[...recordedPrerequisites].some(([, grade]) => grade === null) && <p className={builderStyles.noticeCallout} data-kind="warn">
              {[...recordedPrerequisites].filter(([, grade]) => grade === null).map(([code]) => code).join(', ')} {[...recordedPrerequisites].filter(([, grade]) => grade === null).length === 1 ? 'is' : 'are'} checked in My Profile with no grade.
              Confirm you earned the minimum grade listed below before registering.
            </p>}
            <section className={`${builderStyles.noticePanel} ${builderStyles.noticePlain}`} data-kind="used" aria-labelledby="manual-prerequisite-list">
              <h3 className={builderStyles.noticePanelTitle} id="manual-prerequisite-list">Prerequisites</h3>
              {prerequisiteTexts.length ? <ul className={builderStyles.noticeList}>
                {prerequisiteTexts.map((text) => <li className={builderStyles.noticeItem} key={text}>{text}</li>)}
              </ul> : !reviewedSection && <p className="mb-0">{reviewedCourse?.sections.length
                ? 'No prerequisites are listed for this course.'
                : `${reviewedCourse?.code} isn’t offered in ${term}, so its prerequisites aren’t in this term’s catalog data. Check the UH Mānoa catalog.`}</p>}
              <p className={builderStyles.noticeSub}>{recordedPrerequisites.size > 0
                ? `Recorded in My Profile: ${[...recordedPrerequisites].map(([code, grade]) => `${code} (${grade ?? 'no grade recorded'})`).join(', ')}`
                : 'No listed prerequisite courses are recorded.'}</p>
            </section>
            {(!reviewedSection || prerequisiteTexts.length > 0) && <p className="small mt-3 mb-0">
              Want to update your completed courses? Go to{' '}
              <Link href="/profile" target="_blank" rel="noopener" onClick={() => setProfileOpened(true)}>My Profile</Link>.
              {profileOpened && <button type="button" className="btn btn-link btn-sm p-0 ms-2" onClick={() => router.refresh()}>
                Refresh completed courses
              </button>}
            </p>}
          </Modal.Body>
          <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
            <button type="button" className="btn btn-outline-secondary" onClick={closePrerequisites}>
              {reviewedSection ? 'Cancel' : 'Close'}
            </button>
            {reviewedSection && <button type="button"
              className={`btn ${reviewedSection.prerequisite?.verified === false ? builderStyles.noticeWarn : builderStyles.noticeButton}`}
              onClick={() => selectSection(reviewedCourse.code, reviewedSection)}>
              {reviewedSection.prerequisite?.verified === false ? 'Add anyway'
                : prerequisiteDialog?.retake ? 'Add retake' : 'Add section'}
            </button>}
          </Modal.Footer>
        </> : <>
          <Modal.Header closeButton className={builderStyles.noticeHeader}>
            <Modal.Title as="h2" id="manual-section-modal-title" className={builderStyles.noticeTitle}>Change {changeCourse?.code} section</Modal.Title>
          </Modal.Header>
          <Modal.Body className={`${styles.sections} ${builderStyles.noticeBody}`}>{changeCourse && sectionOptions(changeCourse)}</Modal.Body>
          <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
            <button type="button" className="btn btn-outline-secondary" onClick={() => setChanging(null)}>Cancel</button>
          </Modal.Footer>
        </>}
      </Modal>

      <Modal show={leave.show} onHide={leave.stay} centered aria-labelledby="manual-leave-title"
        className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`}
        onExited={() => {
          if (!focusSaveAfterExit.current) return;
          focusSaveAfterExit.current = false;
          saveButton.current?.click();
        }}>
        <Modal.Header closeButton className={builderStyles.noticeHeader}>
          <Modal.Title as="h2" id="manual-leave-title" className={builderStyles.noticeTitle}>Leave without saving?</Modal.Title>
        </Modal.Header>
        <Modal.Body className={builderStyles.noticeBody}>Your selected sections will be cleared when you leave.</Modal.Body>
        <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
          <button type="button" className="btn btn-outline-secondary" onClick={leave.leave}>Leave Builder</button>
          <button type="button" className={`btn ${builderStyles.noticeButton}`} onClick={() => {
            focusSaveAfterExit.current = true;
            leave.stay();
          }}>Stay and save</button>
        </Modal.Footer>
      </Modal>
    </main>
  );
}
