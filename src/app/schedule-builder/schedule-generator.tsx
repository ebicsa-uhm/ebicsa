'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { Badge, Button, Modal } from 'react-bootstrap';
import { CheckCircleFill, ExclamationTriangleFill, InfoCircle, Search } from 'react-bootstrap-icons';
import { courseParticipation, courseStatus, type IcsCourse } from '@/data/icsCourses';
import { ATTRIBUTE_LABELS } from '@/data/attributeLabels';
import { genEdDesignations } from '@/lib/schedule-gen-ed';
import { generateRecommendedSchedules, ICS_COURSE_TERM, planYears, type CoursePreferences, type PlanYear } from '@/lib/schedule-builder';
import type { getScheduleRecommendations, Recommendation } from '@/lib/schedule-recommendations';
import CoursePreferencesModal from './course-preferences';
import ScheduleSave from './schedule-save';
import { useScheduleLeaveWarning } from './use-schedule-leave-warning';
import styles from './manual/manual-builder.module.css';
import builderStyles from './schedule-builder.module.css';

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const groups = ['Eligible', 'ICS', 'Requirements', 'Gen Eds'] as const;
const colors = [
  ['#d9ecdf', '#08753b'], ['#d9e8f8', '#2568ad'], ['#f6e8cd', '#a86e17'],
  ['#e6def2', '#7856a7'], ['#f5dfe6', '#992c55'],
];
const badgeColors = { Core: 'success', Undergraduate: 'primary', Graduate: 'info', Noncredit: 'secondary' };
type Result = ReturnType<typeof generateRecommendedSchedules>;
type Sections = Result['schedules'][number];
type GenerationSummary = { classes: number; options: number };
type Generation = {
  show: boolean;
  barFilled: boolean;
  barGone: boolean;
  summary: GenerationSummary | null;
  error: string;
};

function CourseBadges({ code, category, tags = [] }: {
  code: string;
  category: Recommendation['category'];
  tags?: string[];
}) {
  const status = courseStatus(code);
  return <span className={styles.badges}>
    {tags.length ? tags.map((tag) => (
      <span className={builderStyles.courseTag} key={tag} title={ATTRIBUTE_LABELS[tag]}>{tag}</span>
    )) : category === 'ICS' ? <Badge bg={badgeColors[status]}>{status}</Badge>
      : <span className={builderStyles.courseTag}>{code.split(' ')[0]}</span>}
  </span>;
}

function formatTime(minutes: number) {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

function readTime(value: FormDataEntryValue | null) {
  const [hour, minute] = String(value).split(':').map(Number);
  return hour * 60 + minute;
}

function hasDesignation(section: IcsCourse, designation: string) {
  return designation ? section.attrCodes?.includes(designation) : Boolean(section.attrCodes?.length);
}

function colorAt(index: number) {
  const [fill, edge] = colors[index % colors.length];
  return { '--course-fill': fill, '--course-edge': edge } as CSSProperties;
}

function WeeklyCalendar({ sections }: { sections: Sections }) {
  const meetings = sections.flatMap(({ code, crn, meetings: times }, index) => (
    times.map((meeting) => ({ ...meeting, code, crn, index }))
  ));
  const start = Math.floor(Math.min(480, ...meetings.map((meeting) => meeting.start)) / 60);
  const end = Math.ceil(Math.max(1020, ...meetings.map((meeting) => meeting.end)) / 60);
  const hours = Array.from({ length: end - start }, (_, index) => start + index);
  const duration = hours.length * 60;

  return (
    <div className={styles.calendarScroll}>
      <div className={styles.calendar} role="group" aria-label="Recurring weekly meetings"
        style={{ gridTemplateColumns: `4rem repeat(${days.length}, minmax(0, 1fr))` }}>
        <div>
          <div className={styles.day}>Time</div>
          {hours.map((hour) => <div className={styles.hour} key={hour}>{formatTime(hour * 60)}</div>)}
        </div>
        {days.map((day) => (
          <div key={day}>
            <div className={styles.day}>{day}</div>
            <div className={styles.dayBody} style={{ '--hours': hours.length } as CSSProperties}>
              {meetings.filter((meeting) => meeting.days.includes(day)).map((meeting, index) => (
                <div className={styles.block} key={`${meeting.crn}-${index}`}
                  style={{ ...colorAt(meeting.index), top: `${(meeting.start - start * 60) / duration * 100}%`,
                    height: `${(meeting.end - meeting.start) / duration * 100}%` }}
                  aria-label={`${meeting.code}, ${day}, ${formatTime(meeting.start)} to ${formatTime(meeting.end)}`}>
                  <strong>{meeting.code}</strong>
                  <span>{formatTime(meeting.start)}–{formatTime(meeting.end)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ScheduleGenerator({ profile }: { profile: ReturnType<typeof getScheduleRecommendations> | null }) {
  const [group, setGroup] = useState<(typeof groups)[number]>('Eligible');
  const [planYear, setPlanYear] = useState<PlanYear>(profile?.initialYear ?? 1);
  const [showPlan, setShowPlan] = useState(false);
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState('14');
  const [designation, setDesignation] = useState('');
  const [preferredDesignations, setPreferredDesignations] = useState<Record<string, string | undefined>>({});
  const [preferred, setPreferred] = useState<string[]>(() => (
    profile?.freshman && profile.recommendations.some(({ code }) => code === 'ICS 111') ? ['ICS 111'] : []
  ));
  const [byCourse, setByCourse] = useState<Record<string, CoursePreferences | undefined>>({});
  const [editing, setEditing] = useState<{ code: string; preferences: CoursePreferences } | null>(null);
  const [result, setResult] = useState<(Result & { year: PlanYear }) | null>(null);
  const [option, setOption] = useState(0);
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [message, setMessage] = useState('');
  const [savedOptions, setSavedOptions] = useState(() => new Set<string>());
  const planButton = useRef<HTMLButtonElement>(null);
  const planCloseButton = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const generateButton = useRef<HTMLButtonElement>(null);
  const restoreGenerateFocus = useRef(false);
  const saveWhenClosed = useRef(false);
  const isGenerating = generation !== null;
  const catalog = profile?.recommendations ?? [];
  const sample = profile?.samplePlan[planYear];
  const genEdCatalog = catalog.filter(({ category }) => category === 'Gen Eds');
  const recommendations = catalog.filter(({ years }) => years.includes(planYear));
  const eligible = catalog.flatMap((course) => {
    const selectedTag = preferredDesignations[course.code];
    if (selectedTag !== undefined) {
      const sections = course.sections.filter((section) => hasDesignation(section, selectedTag));
      return sections.length ? [{ ...course, sections }] : [];
    }
    const automatic = course.category !== 'Gen Eds' || (planYear === 1 && course.limits.includes('global-foundations'));
    return course.years.includes(planYear) && automatic && course.sections.length ? [course] : [];
  });
  const eligibleByCode = new Map(eligible.map((course) => [course.code, course]));
  const activePreferred = preferred.flatMap((code) => {
    const course = eligibleByCode.get(code);
    return course ? [course] : [];
  });
  const sections = result?.schedules[option] ?? [];
  const key = JSON.stringify(sections.map(({ crn }) => crn).sort());
  const credits = sections.reduce((total, section) => total + Number(section.credits), 0);
  const warning = useScheduleLeaveWarning(sections.length > 0 && !savedOptions.has(key));
  const subjects = group === 'Gen Eds' ? genEdCatalog.filter(({ genEdTags }) => (
    designation ? genEdTags?.includes(designation) : genEdTags?.length
  )) : group === 'Requirements' ? recommendations : eligible;
  const matches = subjects.filter(({ code, title, category }) => {
    if (group !== 'Eligible' && group !== 'Gen Eds' && category !== group) return false;
    const search = query.trim().toLowerCase();
    return code.toLowerCase().replaceAll(' ', '').includes(search.replaceAll(' ', '')) || title.toLowerCase().includes(search);
  });

  useEffect(() => {
    if (showPlan) planCloseButton.current?.focus({ preventScroll: true });
  }, [showPlan]);

  useEffect(() => {
    if (generation === null && restoreGenerateFocus.current) {
      restoreGenerateFocus.current = false;
      generateButton.current?.focus({ preventScroll: true });
    }
  }, [generation]);

  useEffect(() => {
    if (!generation?.show || !generation.barGone) return;
    const timer = window.setTimeout(() => {
      setMessage(generation.error);
      setGeneration((current) => current ? { ...current, show: false } : null);
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [generation]);

  function closePlan() {
    setShowPlan(false);
    planButton.current?.focus({ preventScroll: true });
  }

  function toggle(code: string, tag?: string) {
    const selected = preferred.includes(code);
    setPreferred((current) => selected ? current.filter((item) => item !== code) : [...current, code]);
    setPreferredDesignations((current) => ({ ...current, [code]: selected ? undefined : tag }));
  }

  function readPreferences(values: FormData): Required<CoursePreferences> {
    return { days: values.getAll('days').map(String), start: readTime(values.get('start')),
      end: readTime(values.get('end')), format: String(values.get('format') ?? '') };
  }

  function editPreferences(code: string) {
    if (!form.current) return;
    setEditing({ code, preferences: byCourse[code] ?? readPreferences(new FormData(form.current)) });
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || isGenerating || !eligible.length) return;
    const preferences = readPreferences(new FormData(event.currentTarget));
    const goal = Number(target);
    if (!Number.isInteger(goal) || goal < 1 || goal > 20) {
      setMessage('Choose a target between 1 and 20 credits. You need a credit overload approval to take more than 20.');
      return;
    }
    if (preferences.start >= preferences.end) {
      setMessage('Choose an end time after your start time.');
      return;
    }
    setMessage('');
    setGeneration({ show: true, barFilled: false, barGone: false, summary: null, error: '' });
    let summary: GenerationSummary = { classes: 0, options: 0 };
    let error = '';
    try {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 200));
      const next = generateRecommendedSchedules(eligible, activePreferred.map(({ code }) => code), goal, profile.limits, { ...preferences, byCourse });
      if (!next.schedules.length) {
        let detail = 'Try widening your time window, choosing more days, or changing your preferred courses.';
        if (next.unavailable.length) detail = `${next.unavailable.join(', ')} has no section that matches your preferences.`;
        else if (next.requiredMinimum > goal) detail = `Your preferred courses need at least ${next.requiredMinimum} credits. Raise the target or remove a preference.`;
        else if (activePreferred.length > 1) detail = 'Choose preferred courses that can fit together. Sections may overlap or courses may fulfill the same requirement.';
        error = `No schedule fits. ${detail}`;
      } else {
        summary = { classes: next.schedules[0].length, options: next.schedules.length };
        setOption(0);
        setResult({ ...next, year: planYear });
      }
    } catch {
      error = 'Could not generate schedules. Try again.';
    }
    setGeneration((current) => current ? { ...current, summary, error } : null);
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <span><Link href="/">Home</Link> / Schedule Builder</span>
        <div className={styles.planHeader}>
          <h1>Schedule Builder</h1>
          <Link href="/schedule-builder/manual">Manual Builder</Link>
        </div>
      </header>

      <div className={styles.workspace}>
        <section className={`${styles.panel} ${styles.picker}`} aria-label="Generator preferences" onKeyDown={(event) => {
          if (showPlan && event.key === 'Escape') {
            event.preventDefault();
            closePlan();
          }
        }}>
          <div className={styles.summary}>
            <h2>Suggested courses</h2>
            <p>{ICS_COURSE_TERM}{profile && ` · ${profile.name}`}</p>
          </div>
          {!profile ? <p><Link href="/auth/signin">Sign in</Link> for course suggestions.</p> : (
            <>
              <div className={builderStyles.yearPicker}>
                <label>Plan year
                  <select className="form-select" value={planYear} disabled={isGenerating} onChange={(event) => {
                    setPlanYear(Number(event.target.value) as PlanYear);
                    setQuery('');
                    setMessage('');
                  }}>
                    {planYears.map((year) => <option key={year} value={year}>Year {year}</option>)}
                  </select>
                </label>
                <button type="button" ref={planButton} className={builderStyles.yearPlanInfo}
                  aria-label={showPlan ? 'Hide year plan' : 'View year plan'} title={showPlan ? 'Hide year plan' : 'View year plan'}
                  aria-expanded={showPlan} aria-controls={showPlan ? 'year-plan-panel' : undefined}
                  onClick={() => showPlan ? closePlan() : setShowPlan(true)}>
                  <InfoCircle size={19} aria-hidden="true" />
                </button>
              </div>
              {showPlan && sample && <section id="year-plan-panel" className={`${styles.sectionDrawer} ${builderStyles.yearPlan}`}
                aria-labelledby="sample-plan-title">
                <div className={styles.drawerHeader}>
                  <div>
                    <h3 id="sample-plan-title">Year {planYear} sample plan</h3>
                    <a className="small" href={profile.planSource}>Plan source</a>
                  </div>
                  <button type="button" className="btn-close" ref={planCloseButton} aria-label="Close year plan" onClick={closePlan} />
                </div>
                <div className={builderStyles.semesters}>
                  {(['fall', 'spring'] as const).map((semester) => (
                    <div key={semester}>
                      <h4>{semester === 'fall' ? 'Fall' : 'Spring'}</h4>
                      <ul>
                        {sample[semester].map((course) => <li key={course}>{course}</li>)}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>}
              <div className={`${styles.controls} ${builderStyles.courseGroups}`} role="group" aria-label="Course group">
                {groups.map((label) => <button key={label} type="button" data-group={label} aria-pressed={group === label}
                  onClick={() => setGroup(label)}>{label}</button>)}
              </div>
              <div className={styles.searchField}>
                <Search aria-hidden="true" />
                <input type="search" className="form-control" aria-label="Find a suggested course"
                  placeholder="Search courses" value={query} onChange={(event) => setQuery(event.target.value)} />
              </div>
              {group === 'Gen Eds' && <label className={builderStyles.designationPicker}>Designation
                <select className="form-select" value={designation} onChange={(event) => setDesignation(event.target.value)}>
                  <option value="">All designations</option>
                  {genEdDesignations.filter((code) => genEdCatalog.some(({ genEdTags }) => genEdTags?.includes(code))).map((code) => (
                    <option key={code} value={code}>{code} · {ATTRIBUTE_LABELS[code]}</option>
                  ))}
                </select>
                <span className="small text-muted" aria-live="polite">{matches.length} courses · Designations vary by section</span>
              </label>}
              {group === 'Requirements' && <p className={builderStyles.requirementNotice}>
                EBICSA only sees courses recorded in your <Link href="/profile">Profile</Link>. Check STAR for transfer credit, placement, and prerequisites.
              </p>}
              {matches.length > 0 ? <ul className={`${styles.results} ${builderStyles.suggestions}`} aria-label="Suggested courses" tabIndex={0}>
                {matches.map(({ code, title, reason, category, sections: courseSections, available, prerequisites, genEdTags, openGenEdTags }) => {
                  const selected = preferred.includes(code);
                  const browsingGenEd = group === 'Gen Eds';
                  const cardGroup = browsingGenEd ? 'Gen Eds' : category;
                  const tags = browsingGenEd || category === 'Gen Eds' ? genEdTags ?? [] : [];
                  const sectionOpen = browsingGenEd
                    ? (designation ? openGenEdTags?.includes(designation) : Boolean(openGenEdTags?.length)) : available;
                  const canPrefer = browsingGenEd
                    ? courseSections.some((section) => hasDesignation(section, designation)) : courseSections.length > 0;
                  const badges = <CourseBadges code={code} category={cardGroup} tags={tags} />;
                  if (!canPrefer && !selected) return <li key={code}>
                    <details className={builderStyles.requirementCard} data-group={cardGroup}>
                      <summary>
                        <strong>{code}</strong> · {title}{tags.length > 0 && badges}
                        <span className={builderStyles.requirementMeta}>
                          {!browsingGenEd && <span>{reason}</span>}
                          <span className={builderStyles.requirementWarning}>
                            {sectionOpen && <ExclamationTriangleFill aria-hidden="true" />}
                            {sectionOpen ? 'Check prerequisites' : 'No open weekday sections'}
                          </span>
                        </span>
                      </summary>
                      {prerequisites?.length ? (
                        <ul className={builderStyles.prerequisiteList}>
                          {prerequisites.map((text) => <li key={text}>{text}</li>)}
                        </ul>
                      ) : <p className="small px-2 pb-2">Check the UH catalog for prerequisites.</p>}
                    </details>
                  </li>;
                  return <li key={code}>
                    <button type="button" data-group={cardGroup} aria-pressed={selected} disabled={isGenerating} onClick={() => toggle(code, browsingGenEd ? designation : undefined)}
                      aria-label={`${selected ? 'Remove preference for' : 'Prefer'} ${code}`}>
                      <strong>{code}</strong> · {title}
                      {badges}
                      {group === 'Requirements' && <small className="d-block">{reason}</small>}
                    </button>
                  </li>;
                })}
              </ul> : <p role="status" className={styles.catalogNote}>{query.trim() ? 'No matching courses.'
                : group === 'Requirements' ? 'No remaining requirements listed for this year.'
                  : group === 'Gen Eds' ? 'No courses with this designation.' : 'No eligible courses for this year.'}</p>}
            </>
          )}

          <form ref={form} onSubmit={generate} className={builderStyles.generatorForm}>
            <fieldset disabled={!eligible.length || isGenerating} className={builderStyles.generatorForm}>
              {activePreferred.length > 0 && <div>
                <h3 className="h6 mb-1" id="preferred-courses-title">Preferred courses</h3>
                <ul className={`${builderStyles.preferredCourses} list-unstyled mb-0`} aria-labelledby="preferred-courses-title">
                  {activePreferred.map(({ code, category, sections: courseSections }) => {
                    const designation = preferredDesignations[code];
                    const group = designation !== undefined ? 'Gen Eds' : category;
                    const tags = designation ? [designation] : group === 'Gen Eds'
                      ? [...new Set(courseSections.flatMap(({ attrCodes }) => attrCodes ?? []))] : [];
                    return (
                      <li className={`${styles.section} ${builderStyles.preferredCourse}`} data-group={group} key={code}>
                        <div>
                          <strong>{code}</strong>
                          <CourseBadges code={code} category={group} tags={tags} />
                        </div>
                        <div className={styles.controls}>
                          <button type="button" className={styles.changeAction} aria-label={`Edit ${code} preferences`}
                            onClick={() => editPreferences(code)}>Preferences</button>
                          <button type="button" className={styles.removeAction} aria-label={`Remove preference for ${code}`}
                            onClick={() => toggle(code)}>Remove</button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>}

              <div className={styles.filters}>
                <label>Target credits
                  <input className="form-control" type="number" min={1} max={20} required value={target}
                    onChange={(event) => { setTarget(event.target.value); setMessage(''); }} />
                </label>
                <label>Class format
                  <select className="form-select" name="format">
                    <option value="">Any format</option>
                    <option value="In-Person">In person</option>
                    <option>Online</option>
                    <option>Hybrid</option>
                    <option>Online Async</option>
                  </select>
                </label>
              </div>
              <fieldset>
                <legend className="fs-6 fw-semibold mb-1">Available days</legend>
                <div className="d-flex flex-wrap gap-2">
                  {days.map((day) => <label key={day} className="small">
                    <input type="checkbox" name="days" value={day} defaultChecked
                      className={`${builderStyles.scheduleCheckbox} me-1`} />{day}
                  </label>)}
                </div>
              </fieldset>
              <fieldset>
                <legend className="fs-6 fw-semibold mb-1">Weekly time window</legend>
                <div className={builderStyles.timeWindow}>
                  <input aria-label="Start time" className="form-control" type="time" name="start" required defaultValue="08:00" />
                  <span>to</span>
                  <input aria-label="End time" className="form-control" type="time" name="end" required defaultValue="21:00" />
                </div>
              </fieldset>
              {Number(target) > 20 && <p role="alert" className="small text-danger">You need a credit overload approval to take more than 20 credits.</p>}
              <Button type="submit" ref={generateButton} className={builderStyles.generateButton} variant="success">Generate Schedule</Button>
            </fieldset>
            {message && <p role="alert" className="small text-danger">{message}</p>}
          </form>
        </section>

        <section className={styles.panel} aria-label="Schedule preview">
          <div className={styles.planHeader}>
            <div className={styles.summary}>
              <h2>Weekly calendar</h2>
              {result && <p aria-live="polite"><span>Year {result.year} · </span><span>{credits} of {result.target} target credits</span></p>}
            </div>
            <div className={styles.saveArea}>
              <ScheduleSave key={key} term={ICS_COURSE_TERM} crns={sections.map(({ crn }) => crn)}
                disabled={!sections.length || isGenerating} reveal="beside" buttonRef={saveButton}
                onSaved={() => setSavedOptions((current) => new Set(current).add(key))} />
            </div>
          </div>
          <WeeklyCalendar sections={sections} />
          {result && result.schedules.length > 1 && <div className={styles.controls} aria-label="Schedule options">
            <button type="button" disabled={option === 0 || isGenerating} onClick={() => setOption(option - 1)}>‹ Previous</button>
            <span aria-live="polite" className="small">{option + 1} of {result.schedules.length} options</span>
            <button type="button" disabled={option === result.schedules.length - 1 || isGenerating}
              onClick={() => setOption(option + 1)}>Next ›</button>
          </div>}
          <h2>Selected sections</h2>
          {sections.length > 0 ? <div className={styles.selectedRows}>
            {sections.map((section, index) => <div className={`${styles.section} ${styles.courseColor}`} key={section.crn} style={colorAt(index)}>
              <div>
                <strong>{section.code} · Section {section.section ?? section.crn}</strong>
                <small>{section.crn} · {courseParticipation(section)} · {section.credits} credits</small>
                <small>{section.schedule}</small>
                {!!section.attrCodes?.length && <small>{section.attrCodes.join(' · ')}</small>}
              </div>
            </div>)}
          </div> : <p className="small text-muted">No sections yet.</p>}
          {result && credits < result.target && <p className="small" role="status">
            {result.searchLimited ? 'Below your target.' : 'Closest fit under your target.'}
          </p>}
        </section>
      </div>

      <Modal show={generation?.show ?? false} centered backdrop="static" keyboard={false} restoreFocus={false}
        aria-labelledby="schedule-generation-title" className={builderStyles.generationModal}
        dialogClassName={builderStyles.generationDialog}
        onExited={() => {
          restoreGenerateFocus.current = true;
          setGeneration(null);
        }}>
        <Modal.Title as="h2" id="schedule-generation-title" className="visually-hidden">Generating schedule</Modal.Title>
        <Modal.Body className={builderStyles.generationBody}>
          {generation?.barGone && generation.summary ? (
            <div className={builderStyles.generationStatus} role="status">
              {generation.summary.options > 0 ? <>
                <CheckCircleFill className="text-success" size={32} aria-hidden="true" />
                <strong className="fs-5 text-success">Success!</strong>
                <strong>{generation.summary.classes} {generation.summary.classes === 1 ? 'class' : 'classes'} in the first schedule</strong>
                <span>{generation.summary.options} {generation.summary.options === 1 ? 'schedule option' : 'schedule options'} generated</span>
              </> : <>
                <ExclamationTriangleFill className="text-warning" size={28} aria-hidden="true" />
                <strong>0 classes generated</strong>
              </>}
            </div>
          ) : (
            <div className="d-grid gap-2">
              <p className="fw-semibold text-center mb-0" aria-hidden="true">Generating schedule…</p>
              <div className={`progress ${builderStyles.generationProgress}`} role="progressbar"
                aria-label="Schedule generation progress" aria-valuenow={generation?.barFilled ? 100 : undefined}
                data-finishing={!!generation?.barFilled && !!generation.summary}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) {
                    setGeneration((current) => current ? { ...current, barGone: true } : null);
                  }
                }}>
                <div className={builderStyles.generationFill}
                  onAnimationEnd={() => setGeneration((current) => current ? { ...current, barFilled: true } : null)} />
              </div>
            </div>
          )}
        </Modal.Body>
      </Modal>

      {editing && <CoursePreferencesModal key={editing.code} code={editing.code} dataTerm={ICS_COURSE_TERM}
        weekdays={days} sections={eligible.find(({ code }) => code === editing.code)?.sections}
        preferences={editing.preferences}
        onClose={() => setEditing(null)} onApply={(preferences) => {
          setByCourse((current) => ({ ...current, [editing.code]: preferences }));
          setEditing(null);
        }} />}

      <Modal show={warning.show} onHide={warning.stay} centered aria-labelledby="leave-builder-title"
        onExited={() => {
          if (saveWhenClosed.current) {
            saveWhenClosed.current = false;
            saveButton.current?.click();
          }
        }}>
        <Modal.Header closeButton><Modal.Title id="leave-builder-title">Leave without saving?</Modal.Title></Modal.Header>
        <Modal.Body>Leaving the Builder clears your generated options. You’ll need to generate them again when you return.</Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={warning.leave}>Leave Builder</Button>
          <Button variant="success" onClick={() => { saveWhenClosed.current = true; warning.stay(); }}>Stay and save</Button>
        </Modal.Footer>
      </Modal>
    </main>
  );
}
