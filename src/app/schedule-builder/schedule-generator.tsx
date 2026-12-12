'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, Fragment, type ReactNode } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { Badge, Button, Modal } from 'react-bootstrap';
import { CheckCircleFill, ExclamationTriangleFill, InfoCircle, Search, StarFill } from 'react-bootstrap-icons';
import { courseNumber, courseParticipation, courseStatus, type IcsCourse } from '@/data/icsCourses';
import { ATTRIBUTE_LABELS } from '@/data/attributeLabels';
import { genEdDesignations } from '@/lib/schedule-gen-ed';
import type { RequirementProgress } from '@/lib/multi-course-requirements';
import { generateRecommendedSchedules, labLecture, ICS_COURSE_TERM, type CoursePreferences, type PlanYear, type SchedulePlanYear } from '@/lib/schedule-builder';
import { storePrerequisiteDraft, type PrerequisiteConfirmation, type PrerequisiteDraft } from '@/lib/schedule-prerequisite-confirmations';
import { neededDesignations } from '@/lib/schedule-plan';
import { coversReviewedPrerequisites, type getScheduleRecommendations, type Recommendation } from '@/lib/schedule-recommendations';
import CoursePreferencesModal from './course-preferences';
import SectionRow from './section-row';
import { readPreferredDraft, scheduleDraftHref, writePreferredDraft } from './schedule-draft';
import { formatScheduleTime as formatTime, scheduleCourseColor as colorAt, schedulePlanYearLabel } from './schedule-presentation';
import PlanYearPicker from './plan-year-picker';
import ScheduleSave from './schedule-save';
import { useScheduleLeaveWarning } from './use-schedule-leave-warning';
import { prefetchBuilder, slideToBuilder, useRevealOnce } from './builder-slide';
import styles from './manual/manual-builder.module.css';
import builderStyles from './schedule-builder.module.css';

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const recommendedGroup = 'Recommended';
const MAX_CREDITS = 20;
const groups = [recommendedGroup, 'ICS', 'Requirements', 'Gen Eds'] as const;
const badgeColors = { Core: 'success', Undergraduate: 'primary', Graduate: 'info', Noncredit: 'secondary' };
type Result = ReturnType<typeof generateRecommendedSchedules>;
type GeneratedResult = Result & { year: SchedulePlanYear; confirmations: PrerequisiteConfirmation[] };
type Sections = Result['schedules'][number];
type GenerationSummary = { classes: number; options: number };
type NoticeCourse = { code: string; title: string; category: Recommendation['category']; tags?: string[]; reason?: string; credits?: string; missing?: string[] };
type GenerationNotice = { skipped: NoticeCourse[]; used: NoticeCourse[] };

// Group by department only when more than one appears, e.g. ICS alongside MATH.
function DepartmentGroups({ courses, mixed, action }: { courses: NoticeCourse[]; mixed: boolean; action?: (code: string) => ReactNode }) {
  const grouped = Map.groupBy(courses, ({ code }) => code.split(' ')[0]);
  return <>{[...grouped].map(([department, items]) => (
    <Fragment key={department}>
      {mixed && <h4 className={builderStyles.noticeDepartment}>{department}</h4>}
      <ul className={builderStyles.noticeList}>
        {items.map(({ code, title, category, tags, reason, credits }) => (
          <li className={builderStyles.noticeItem} key={code}>
            <span className={builderStyles.noticeLine}>
              <span><span className={builderStyles.noticeCode}>{code}</span> · {title}</span>
              {credits && <span className={builderStyles.noticeCredits}>{credits} cr</span>}
            </span>
            <CourseBadges code={code} category={category} tags={tags} />
            {reason && <span className={builderStyles.noticeSub}>{reason}</span>}
            {action?.(code)}
          </li>
        ))}
      </ul>
    </Fragment>
  ))}</>;
}
type GenerationFailure = Pick<Result, 'timeConflicts'> & { reason: string; problems?: { code: string; reason: string; fix: string }[] };
type Generation = {
  show: boolean;
  barFilled: boolean;
  barGone: boolean;
  summary: GenerationSummary | null;
  result: GeneratedResult | null;
  failure: GenerationFailure | null;
  notice: GenerationNotice | null;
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

function readTime(value: FormDataEntryValue | null) {
  const [hour, minute] = String(value).split(':').map(Number);
  return hour * 60 + minute;
}

const formatLabels: Record<string, string> = { '': 'Any format', 'In-Person': 'In person' };

function summarizePreferences(values: FormData) {
  const chosen = values.getAll('days').map(String);
  const dayText = chosen.length === days.length ? 'Mon–Fri' : chosen.join(', ') || 'No days';
  const format = String(values.get('format') ?? '');
  return `${dayText} · ${formatTime(readTime(values.get('start')))}–${formatTime(readTime(values.get('end')))} · ${formatLabels[format] ?? format}`;
}

function hasDesignation(section: IcsCourse, designation: string) {
  return designation ? section.attrCodes?.includes(designation) : Boolean(section.attrCodes?.length);
}

function WeeklyCalendar({ sections }: { sections: Sections }) {
  const meetings = sections.flatMap(({ code, crn, meetings: times }, index) => (
    times.map((meeting) => ({ ...meeting, code, crn, index }))
  ));
  const start = Math.floor(Math.min(480, ...meetings.map((meeting) => meeting.start)) / 60);
  const end = Math.ceil(Math.max(1020, ...meetings.map((meeting) => meeting.end)) / 60);
  const hours = Array.from({ length: end - start }, (_, index) => start + index);
  const duration = hours.length * 60;
  const calendarDays = [...days, ...['Sat', 'Sun'].filter((day) => meetings.some((meeting) => meeting.days.includes(day)))];

  return (
    <div className={styles.calendarScroll}>
      <div className={styles.calendar} role="group" aria-label="Recurring weekly meetings"
        style={{ gridTemplateColumns: `4rem repeat(${calendarDays.length}, minmax(0, 1fr))` }}>
        <div>
          <div className={styles.day}>Time</div>
          {hours.map((hour) => <div className={styles.hour} key={hour}>{formatTime(hour * 60)}</div>)}
        </div>
        {calendarDays.map((day) => (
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

export default function ScheduleGenerator({
  profile, ownerId, initialSections, initiallySaved, prerequisiteDraft, draftNotice, draftYear, graduationYear, completedPlanCourses = [], requirements, designations,
}: {
  profile: ReturnType<typeof getScheduleRecommendations> | null;
  ownerId?: number;
  initialSections: Sections;
  initiallySaved?: boolean;
  prerequisiteDraft?: PrerequisiteDraft;
  draftNotice?: string;
  draftYear?: SchedulePlanYear;
  graduationYear?: PlanYear | null;
  completedPlanCourses?: string[];
  requirements?: RequirementProgress[];
  designations?: Record<string, string[]>;
}) {
  const router = useRouter();
  useRevealOnce();
  const [group, setGroup] = useState<(typeof groups)[number]>(draftYear === 'graduate' ? 'ICS' : recommendedGroup);
  const [chosenYear, setChosenYear] = useState<SchedulePlanYear | null>(draftYear ?? null);
  const currentYear = profile?.initialYear ?? 1;
  const planYear = chosenYear ?? currentYear;
  const isEarlierYear = planYear !== 'graduate' && planYear < currentYear;
  const [showPlan, setShowPlan] = useState(false);
  const [query, setQuery] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [leavingPreferred, setLeavingPreferred] = useState<string | null>(null);
  const [ignorePrerequisites, setIgnorePrerequisites] = useState(false);
  const [confirmIgnore, setConfirmIgnore] = useState(false);
  const [target, setTarget] = useState('14');
  const [designation, setDesignation] = useState('');
  const [genEdReview, setGenEdReview] = useState<{ code: string; designation: string } | null>(null);
  const [preferredDesignations, setPreferredDesignations] = useState<Record<string, string | undefined>>({});
  const [chosenCourses, setChosenCourses] = useState<string[]>([]);
  const [retakes, setRetakes] = useState<string[]>([]);
  const [retakeCourse, setRetakeCourse] = useState<Recommendation | null>(null);
  const [byCourse, setByCourse] = useState<Record<string, CoursePreferences | undefined>>({});
  const [approved, setApproved] = useState<Record<string, string[] | undefined>>({});
  const [prerequisiteDialog, setPrerequisiteDialog] = useState<{ course: Recommendation; stage: 'details' | 'prefer' | 'override' } | null>(null);
  const [claimedCodes, setClaimedCodes] = useState<string[]>([]);
  const [editing, setEditing] = useState<{ code: string; preferences: CoursePreferences } | null>(null);
  const [result, setResult] = useState<GeneratedResult | null>(null);
  const [option, setOption] = useState(0);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [preferenceSummary, setPreferenceSummary] = useState('Mon–Fri · 8:00 AM–9:00 PM · Any format');
  const [offerFor, setOfferFor] = useState<string | null>(null);
  const [offerGenerate, setOfferGenerate] = useState<string | null>(null);
  const [generationNotice, setGenerationNotice] = useState<GenerationNotice | null>(null);
  const [generationFailure, setGenerationFailure] = useState<(GenerationFailure & { show: boolean }) | null>(null);
  const [message, setMessage] = useState('');
  const [savedOptions, setSavedOptions] = useState(() => new Set(initiallySaved
    ? [JSON.stringify(initialSections.map(({ crn }) => crn).sort())] : []));
  const [profileOpened, setProfileOpened] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const flyFrom = useRef<{ code: string; rect: DOMRect } | null>(null);
  const flyBack = useRef<{ code: string; rect: DOMRect } | null>(null);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  // Saved preferences are only restored when coming back from the Manual Builder with a schedule, not on a fresh visit.
  const cameWithSchedule = useRef(initialSections.length > 0);
  const saveButton = useRef<HTMLButtonElement>(null);
  const generateButton = useRef<HTMLButtonElement>(null);
  const manualButton = useRef<HTMLButtonElement>(null);
  const [highlightManual, setHighlightManual] = useState(false);
  const restoreGenerateFocus = useRef(false);
  const saveWhenClosed = useRef(false);
  const isGenerating = generation !== null;
  const mixedDepartments = new Set([...(generationNotice?.skipped ?? []), ...(generationNotice?.used ?? [])]
    .map(({ code }) => code.split(' ')[0])).size > 1;
  const catalog = profile?.recommendations ?? [];
  const completedCodes = new Set(catalog.filter(({ completed }) => completed).map(({ code }) => code));
  const preferred = chosenCourses
    .filter((code) => !completedCodes.has(code) || retakes.includes(code));
  const dialogCourse = prerequisiteDialog && (
    catalog.find(({ code }) => code === prerequisiteDialog.course.code) ?? prerequisiteDialog.course
  );
  const missingPrerequisites = dialogCourse?.prerequisiteCourses?.filter(({ recorded }) => !recorded) ?? [];
  const selectedClaims = missingPrerequisites.filter(({ code }) => claimedCodes.includes(code)).map(({ code }) => code);
  const ungradedPrerequisites = dialogCourse?.prerequisiteCourses?.filter(({ recorded, grade }) => recorded && grade === null) ?? [];
  const verifiedInProfile = Boolean(dialogCourse?.sections.length || dialogCourse?.retakeSections?.length);
  const canAddPreference = verifiedInProfile || (dialogCourse && coversReviewedPrerequisites(dialogCourse, selectedClaims));
  const genEdCatalog = catalog.filter(({ category }) => category === 'Gen Eds');
  const genEdReviewCourse = genEdCatalog.find(({ code }) => code === genEdReview?.code);
  const genEdReviewRequirements = genEdReview && [...new Set(genEdReviewCourse?.sectionsToReview
    ?.filter((section) => hasDesignation(section, genEdReview.designation))
    .flatMap(({ prerequisites }) => prerequisites ? [prerequisites] : []))];
  const showIcsCourse = (course: Recommendation) => {
    const graduate = courseStatus(course.code) === 'Graduate';
    const number = courseNumber(course.code);
    return planYear === 'graduate' ? graduate : !graduate && (
      course.core || (number < 400 && !course.browseOnly && yearsFit(course.years)) || (planYear === 4 && number >= 400)
    );
  };
  // The selected year plus any earlier year: sample-plan courses from past semesters you haven't completed get filled in too.
  const yearsFit = (years: SchedulePlanYear[]) => planYear === 'graduate' ? years.includes(planYear)
    : years.some((year) => typeof year === 'number' && year <= planYear);
  const inPlan = (course: Recommendation) => course.category === 'ICS' ? showIcsCourse(course) : planYear !== 'graduate';
  // Preferred courses stay in play whatever plan year is showing; only the browsing lists follow the year.
  const inScope = (course: Recommendation) => inPlan(course) || preferred.includes(course.code)
    || preferred.includes(labLecture(course.code) ?? `${course.code}L`);
  const confirmedCourses = new Set(catalog.flatMap((course) => inScope(course) ? approved[course.code] ?? [] : []));
  // Ignoring prerequisites treats every course's unverified sections as schedulable. Gen Eds are left alone:
  // their review sections are mostly enrollment restrictions, not prerequisites.
  const usable = ignorePrerequisites ? catalog.map((course) => course.category === 'Gen Eds' || course.completed || !course.sectionsToReview?.length
    ? course : { ...course, sections: [...course.sections, ...course.sectionsToReview] }) : catalog;
  // Only the semester being scheduled counts; the plan's other semester is a different term.
  const termSemester = /fall/i.test(ICS_COURSE_TERM) ? 'fall' as const : /spring/i.test(ICS_COURSE_TERM) ? 'spring' as const : undefined;
  const wi = requirements?.find(({ key }) => key === 'WI');
  const neededTags = planYear === 'graduate' || !profile ? new Map<string, number>()
    : neededDesignations(profile.samplePlan, planYear, designations ?? {}, !!wi && wi.counted.length < wi.needed, termSemester);
  const courseLevel = (code: string) => Number(/\d{3}/.exec(code)?.[0] ?? 0);
  const candidates = usable.flatMap((course) => {
    if (confirmedCourses.has(course.code) || !inScope(course)) return [];
    if (course.completed) {
      if (!retakes.includes(course.code) || !preferred.includes(course.code)) return [];
      const sections = approved[course.code] ? course.sectionsToReview : course.retakeSections;
      return sections?.length ? [{ ...course, sections }] : [];
    }
    const selectedTag = preferredDesignations[course.code];
    if (selectedTag !== undefined) {
      const candidates = approved[course.code] ? [...course.sections, ...(course.sectionsToReview ?? [])] : course.sections;
      const sections = candidates.filter((section) => hasDesignation(section, selectedTag));
      return sections.length ? [{ ...course, sections, limits: approved[course.code] ? [] : course.limits }] : [];
    }
    if (preferred.includes(course.code)) {
      const sections = approved[course.code] ? course.sectionsToReview ?? [] : course.sections;
      return sections.length ? [{ ...course, sections }] : [];
    }
    // A preferred course's lab (or lecture) comes with it, whatever its plan year.
    const partner = labLecture(course.code) ?? `${course.code}L`;
    if (preferred.includes(partner)) {
      const sections = approved[partner] || approved[course.code] ? [...course.sections, ...(course.sectionsToReview ?? [])] : course.sections;
      return sections.length ? [{ ...course, sections }] : [];
    }
    // A Gen Ed is only added when the sample plan still asks for its designation (e.g. DB is skipped once completed).
    const fillsNeed = course.limits.some((limit) => limit.startsWith('filler-') && neededTags.get(limit.slice(7)) !== undefined
      && courseLevel(course.code) >= neededTags.get(limit.slice(7))!);
    const automatic = !course.browseOnly && (course.category !== 'Gen Eds'
      || (planYear === 1 && course.limits.includes('global-foundations'))
      || fillsNeed);
    return yearsFit(course.years) && automatic && course.sections.length ? [course] : [];
  });
  // Gen Ed fillers only round out a schedule; without a plan course or preference there is nothing to build around.
  const hasBase = candidates.some((course) => course.category !== 'Gen Eds' || preferred.includes(course.code)
    || (planYear === 1 && course.limits.includes('global-foundations')));
  // A lab is always taken with its lecture, so neither is offered without the other (unless the lecture is done).
  const candidateCodes = new Set(candidates.map(({ code }) => code));
  const hasPartner = (code: string) => {
    const partner = labLecture(code) ?? `${code}L`;
    const listed = catalog.find((course) => course.code === partner);
    return !listed || listed.completed || candidateCodes.has(partner);
  };
  const eligible = hasBase ? candidates.filter(({ code }) => hasPartner(code)) : [];
  const eligibleByCode = new Map(eligible.map((course) => [course.code, course]));
  // Year plan courses the schedule left out, and why, for the post-generation summary.
  function skippedPlanCourses(used: Sections) {
    if (planYear === 'graduate') return [];
    const usedCodes = new Set(used.map(({ code }) => code));
    const sharedGroups = (course: Recommendation) => course.limits.filter((group) => group !== 'ics-options' && group !== 'global-foundations');
    const filledGroups = new Set(catalog.filter(({ code }) => usedCodes.has(code)).flatMap(sharedGroups));
    return catalog.flatMap((course) => {
      if (course.category === 'Gen Eds' || course.browseOnly || course.completed || !yearsFit(course.years)
        || usedCodes.has(course.code) || sharedGroups(course).some((group) => filledGroups.has(group))) return [];
      const missing = course.prerequisiteCourses?.filter(({ recorded }) => !recorded).map(({ code }) => code) ?? [];
      let reason = 'It didn’t fit with your other classes, time window or credit target.';
      if (!course.sections.length) {
        reason = course.sectionsToReview?.length
          ? (missing.length ? `Its prerequisites aren’t recorded in My Profile: ${missing.join(', ')}.` : 'Its prerequisites couldn’t be verified from My Profile.')
          : `No open sections are listed for ${ICS_COURSE_TERM}.`;
      }
      return [{ code: course.code, title: course.title, category: course.category, tags: course.genEdTags, reason,
        missing: course.sections.length || !course.sectionsToReview?.length ? [] : missing }];
    });
  }
  const activePreferred = preferred.flatMap((code) => {
    const course = eligibleByCode.get(code);
    return course ? [course] : [];
  });
  // Preferred courses always end up in the schedule, so together they can't pass the 20-credit limit.
  const creditsOf = (code: string) => {
    const course = catalog.find((item) => item.code === code);
    const options = [...(course?.sections ?? []), ...(course?.retakeSections ?? []), ...(course?.sectionsToReview ?? [])]
      .map(({ credits: value }) => Number(value)).filter((value) => value > 0);
    return options.length ? Math.min(...options) : 0;
  };
  const preferredCredits = preferred.reduce((total, code) => total + creditsOf(code), 0);
  const overCreditCap = (code: string) => !preferred.includes(code) && preferredCredits + creditsOf(code) > MAX_CREDITS;
  const creditCapMessage = `Preferred courses can’t add up to more than ${MAX_CREDITS} credits, the most you can take without an overload approval.`;
  const visibleResult = isGenerating ? null : result;
  const currentSections = result?.schedules[option] ?? initialSections;
  const activeDraft = result ? undefined : prerequisiteDraft;
  const sections = isGenerating ? [] : currentSections;
  // Plain-language reason a section is in the schedule on screen (the "Why was this chosen?" button).
  function whyChosen({ code, attrCodes = [] }: { code: string; attrCodes?: string[] }) {
    const partner = labLecture(code) ?? `${code}L`;
    if (preferred.includes(code)) return `You preferred ${code}, so every schedule includes it.`;
    if (preferred.includes(partner)) return `${code} is taken together with ${partner}, which you preferred. Labs and lectures always go together.`;
    const course = catalog.find((item) => item.code === code);
    const year = planYear === 'graduate' ? 'graduate' : `Year ${planYear}`;
    const behind = typeof planYear === 'number' && course && !course.years.includes(planYear) ? course.years.find((y) => typeof y === 'number' && y < planYear) : undefined;
    if (behind && course?.category !== 'Gen Eds') return `${code} was on your Year ${behind} sample plan and isn’t completed yet, so it’s filled in now.`;
    if (course?.category === 'ICS') return `${code} is an ICS course on your ${year} sample plan.`;
    if (course && course.category !== 'Gen Eds') return `${code} is on your ${year} sample plan and you haven’t completed it.`;
    const fills = attrCodes.filter((tag) => neededTags.has(tag) && courseLevel(code) >= neededTags.get(tag)!);
    if (fills.length) {
      const named = fills.map((tag) => ATTRIBUTE_LABELS[tag] ?? tag);
      const arts = fills.some((tag) => ['DA', 'DH', 'DL'].includes(tag)) && neededTags.get(fills.find((tag) => ['DA', 'DH', 'DL'].includes(tag))!) === 300;
      return `Your sample plan (through ${year}) still needs ${arts ? 'a 300-level or higher ' : ''}${named.join(' / ')}, and you haven’t completed one. ${code} fills it.`;
    }
    if (planYear === 1 && course?.limits.includes('global-foundations')) return `${code} counts toward the two Global & Multicultural Foundations groups you still need.`;
    return `${code} was added to help reach your ${target}-credit target.`;
  }
  const scheduledDesignations: Record<string, string[]> = {};
  for (const { code, attrCodes } of sections) {
    for (const tag of new Set(attrCodes?.map((attr) => attr === 'W' ? 'WI' : attr))) {
      scheduledDesignations[tag] = [...new Set([...(scheduledDesignations[tag] ?? []), code])];
    }
  }
  const crns = sections.map(({ crn }) => crn);
  const confirmations = visibleResult?.confirmations.filter(({ crn }) => crns.includes(crn)) ?? [];
  const key = JSON.stringify(currentSections.map(({ crn }) => crn).sort());
  const credits = sections.reduce((total, section) => total + Number(section.credits), 0);
  const warning = useScheduleLeaveWarning(currentSections.length > 0 && !savedOptions.has(key));
  const recommendations = catalog.flatMap((course) => {
    if (course.browseOnly || course.completed || !yearsFit(course.years)) return [];
    const schedulable = eligibleByCode.get(course.code);
    // Recommended lists only courses whose prerequisites My Profile verifies; the ICS tab shows the rest.
    return schedulable && !approved[course.code] ? [schedulable] : [];
  });
  const subjects = group === 'Gen Eds' ? genEdCatalog.filter(({ genEdTags }) => (
    designation ? genEdTags?.includes(designation) : genEdTags?.length
  )) : group === 'Requirements' ? catalog.filter(({ category }) => category === 'Requirements')
    : group === 'ICS' ? catalog.filter((course) => course.category === 'ICS' && showIcsCourse(course)) : recommendations;
  const recommendedForYear = ({ browseOnly, years }: Recommendation) => planYear !== 'graduate' && !browseOnly && yearsFit(years);
  const visibleGroups = planYear === 'graduate' ? groups.filter((label) => label === 'ICS' || label === recommendedGroup) : groups;
  const matches = subjects.filter(({ code, title }) => {
    const search = query.trim().toLowerCase();
    return code.toLowerCase().replaceAll(' ', '').includes(search.replaceAll(' ', '')) || title.toLowerCase().includes(search);
  // Available means some section has open seats, whether or not My Profile verifies its prerequisites.
  // A preferred course lives in the Preferred list, so it leaves the search results until it's removed.
  }).filter(({ code, available }) => !preferred.includes(code) && (!availableOnly || available)).sort((a, b) => {
    if (group !== 'ICS' && group !== 'Requirements') return 0;
    const completionOrder = Number(Boolean(a.completed)) - Number(Boolean(b.completed));
    return completionOrder || Number(recommendedForYear(b)) - Number(recommendedForYear(a));
  });

  // Slide a new Preferred entry in from the left; a returning course slides back to its card.
  useLayoutEffect(() => {
    const back = flyBack.current;
    const card = back && document.querySelector<HTMLElement>(`[data-suggestion="${CSS.escape(back.code)}"]`);
    flyBack.current = null;
    if (back && card) {
      const rect = card.getBoundingClientRect();
      card.animate([
        { transform: `translate(${back.rect.left - rect.left}px, ${back.rect.top - rect.top}px)`, opacity: 0.4 },
        { transform: 'none', opacity: 1 },
      ], { duration: 450, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    }
    const from = flyFrom.current;
    flyFrom.current = null;
    const entry = from && document.querySelector<HTMLElement>(`[data-preferred="${CSS.escape(from.code)}"]`);
    if (!from || !entry || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Mirrors the removal, which slides out to the right.
    entry.animate([
      { transform: 'translateX(-1.5rem)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ], { duration: 300, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  }, [chosenCourses]);

  /* eslint-disable react-hooks/set-state-in-effect -- sessionStorage is only readable after hydration */
  useEffect(() => {
    const saved = readPreferredDraft();
    if (saved && cameWithSchedule.current) {
      setChosenCourses(saved.chosen);
      setApproved(saved.approved);
      setRetakes(saved.retakes);
      setPreferredDesignations(saved.designations);
      setByCourse(saved.byCourse as Record<string, CoursePreferences | undefined>);
    }
    setPreferencesLoaded(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    // Wait until the saved values are in state, or the empty initial state would overwrite them.
    if (preferencesLoaded) {
      writePreferredDraft({ chosen: chosenCourses, approved, retakes, designations: preferredDesignations, byCourse });
    }
  }, [preferencesLoaded, chosenCourses, approved, retakes, preferredDesignations, byCourse]);

  useEffect(() => {
    if (generation === null && generationFailure === null && restoreGenerateFocus.current) {
      restoreGenerateFocus.current = false;
      generateButton.current?.focus({ preventScroll: true });
    }
  }, [generation, generationFailure]);

  useEffect(() => {
    if (!generation?.show || !generation.barGone) return;
    const timer = window.setTimeout(() => {
      setGeneration((current) => current ? { ...current, show: false } : null);
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [generation]);

  useEffect(() => {
    if (!profileOpened) return;
    function refreshProfile() {
      router.refresh();
    }
    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') refreshProfile();
    }
    window.addEventListener('focus', refreshProfile);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.removeEventListener('focus', refreshProfile);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [profileOpened, router]);

  // Remembers where a course card sits so its new Preferred entry can slide in from there.
  function rememberCard(code: string) {
    const card = document.querySelector(`[data-suggestion="${CSS.escape(code)}"]`);
    if (card) flyFrom.current = { code, rect: card.getBoundingClientRect() };
  }

  // Slides the entry out, then drops the preference; the course reappears in the search results from where it was.
  function removePreferred(code: string) {
    const entry = document.querySelector(`[data-preferred="${CSS.escape(code)}"]`);
    if (!entry || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      toggle(code);
      return;
    }
    flyBack.current = { code, rect: entry.getBoundingClientRect() };
    setLeavingPreferred(code);
    window.setTimeout(() => {
      setLeavingPreferred(null);
      toggle(code);
    }, 220);
  }

  function toggle(code: string, tag?: string) {
    const selected = preferred.includes(code);
    if (!selected) rememberCard(code);
    if (!selected && overCreditCap(code)) {
      setMessage(creditCapMessage);
      return;
    }
    setChosenCourses((current) => {
      const otherCourses = current.filter((item) => item !== code);
      return selected ? otherCourses : [...otherCourses, code];
    });
    setPreferredDesignations((current) => ({ ...current, [code]: selected ? undefined : tag }));
    if (selected) {
      setApproved((current) => ({ ...current, [code]: undefined }));
      setRetakes((current) => current.filter((retake) => retake !== code));
    }
  }

  function confirmGenEdPreference() {
    if (!genEdReview) return;
    const { code, designation: selectedDesignation } = genEdReview;
    setApproved((current) => ({ ...current, [code]: [] }));
    toggle(code, selectedDesignation);
    setGenEdReview(null);
  }

  function closePrerequisites() {
    setProfileOpened(false);
    setPrerequisiteDialog(null);
  }

  function showPrerequisites(course: Recommendation, confirm = false) {
    setClaimedCodes([]);
    setPrerequisiteDialog({ course, stage: confirm ? 'prefer' : 'details' });
  }

  function confirmRetake() {
    if (!retakeCourse) return;
    const { code, retakeSections } = retakeCourse;
    setRetakeCourse(null);
    if (retakeSections?.length) {
      setRetakes((current) => [...current, code]);
      toggle(code);
    } else {
      showPrerequisites(retakeCourse, true);
    }
  }

  function confirmPreference() {
    if (!prerequisiteDialog || !dialogCourse) return;
    const { code } = dialogCourse;
    if (overCreditCap(code)) {
      setMessage(creditCapMessage);
      closePrerequisites();
      return;
    }
    if (verifiedInProfile) {
      if (dialogCourse.completed) setRetakes((current) => [...current, code]);
      toggle(code);
    } else if (canAddPreference || prerequisiteDialog.stage === 'override') {
      if (dialogCourse.completed) setRetakes((current) => [...current, code]);
      setApproved((current) => ({
        ...current, ...Object.fromEntries(selectedClaims.map((claim) => [claim, undefined])), [code]: selectedClaims,
      }));
      setPreferredDesignations((current) => ({
        ...current, ...Object.fromEntries(selectedClaims.map((claim) => [claim, undefined])), [code]: undefined,
      }));
      rememberCard(code);
      setChosenCourses((current) => [...current.filter((item) => item !== code && !selectedClaims.includes(item)), code]);
    } else {
      setPrerequisiteDialog({ ...prerequisiteDialog, stage: 'override' });
      return;
    }
    if (offerFor === code) { setOfferFor(null); setOfferGenerate(code); }
    closePrerequisites();
  }

  // Scrolls to the Edit in Manual Builder button without opening it.
  function showManualButton() {
    manualButton.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    manualButton.current?.focus({ preventScroll: true });
    setHighlightManual(true);
    window.setTimeout(() => setHighlightManual(false), 1800);
  }

  function prefetchManualBuilder() {
    if (visibleResult?.confirmations.length && ownerId !== undefined) return; // a fresh token is made on click, so the URL is not known yet
    prefetchBuilder(router, scheduleDraftHref('manual', crns, activeDraft?.token, planYear));
  }

  function editInManualBuilder() {
    let token = activeDraft?.token;
    if (visibleResult?.confirmations.length && ownerId !== undefined) {
      try {
        token = crypto.randomUUID();
        storePrerequisiteDraft({ token, ownerId }, visibleResult.confirmations);
      } catch {
        setMessage('Browser storage is unavailable. Save this option in the Generator to keep your prerequisite confirmations.');
        return;
      }
    }
    slideToBuilder(router, scheduleDraftHref('manual', crns, token, planYear), 'forward');
  }

  function readPreferences(values: FormData): Required<CoursePreferences> {
    return { days: values.getAll('days').map(String), start: readTime(values.get('start')),
      end: readTime(values.get('end')), format: String(values.get('format') ?? '') };
  }

  function editPreferences(code: string) {
    if (!form.current) return;
    setEditing({ code, preferences: byCourse[code] ?? readPreferences(new FormData(form.current)) });
  }

  // Why a preferred course can't be scheduled, and what the student can do about it.
  function explainMissing(code: string) {
    const course = catalog.find((item) => item.code === code);
    const problem = (reason: string, fix: string) => ({ code, reason, fix });
    if (!course) return problem('isn’t in this plan’s course list.', 'Remove it from your preferences.');
    const reasonFor = (item: Recommendation): [string, string] | null => {
      const approver = Object.entries(approved).find(([other, claims]) => other !== item.code && claims?.includes(item.code))?.[0];
      if (confirmedCourses.has(item.code)) {
        return [`is counted as completed because you confirmed it as a prerequisite${approver ? ` for ${approver}` : ''}.`,
          `Remove the preference for ${approver ?? 'that course'}, or remove ${item.code} from your preferences.`];
      }
      if (!inPlan(item)) return [`isn’t part of the ${schedulePlanYearLabel(planYear)} plan.`, 'Switch the plan year, or remove it from your preferences.'];
      if (!item.available) return [`has no open sections in ${ICS_COURSE_TERM}.`, 'Remove it from your preferences, or look for it in a later term on STAR.'];
      if (!approved[item.code] && !item.sections.length && item.sectionsToReview?.length) {
        return ['needs its prerequisites reviewed first.', 'Open its Prerequisites, confirm the ones you’ve completed, then prefer it again. You can also add completed courses in My Profile.'];
      }
      return null;
    };
    const own = reasonFor(course);
    if (own) return problem(...own);
    const partnerCode = labLecture(code) ?? `${code}L`;
    const partner = catalog.find((item) => item.code === partnerCode);
    if (partner && !partner.completed && !candidateCodes.has(partnerCode)) {
      const kind = labLecture(code) ? 'lecture' : 'lab';
      const [why, fix] = reasonFor(partner) ?? ['has no open section you can schedule.', 'Remove this preference.'];
      return problem(`must be taken with its ${kind} ${partnerCode}, which ${why}`, fix.replace(/\bit\b/, partnerCode));
    }
    return problem('has no open section you can schedule.', 'Remove it from your preferences.');
  }

  function submitGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || isEarlierYear || isGenerating || !eligible.length) return;
    if (ignorePrerequisites) setConfirmIgnore(true);
    else void generate(event.currentTarget);
  }

  async function generate(formElement: HTMLFormElement) {
    if (!profile) return;
    const preferences = readPreferences(new FormData(formElement));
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
    setGeneration({ show: true, barFilled: false, barGone: false, summary: null, result: null, failure: null, notice: null });
    let summary: GenerationSummary = { classes: 0, options: 0 };
    let failure: GenerationFailure | null = null;
    let generated: GeneratedResult | null = null;
    let notice: GenerationNotice | null = null;
    try {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 200));
      // A preferred course that dropped out of the eligible list (no open section, or no lab to go with it) must not vanish silently.
      const missing = preferred.filter((code) => !eligibleByCode.has(code) || !hasPartner(code));
      const problems = missing.map(explainMissing);
      const next = missing.length ? null : generateRecommendedSchedules(eligible, activePreferred.map(({ code }) => code), goal, profile.limits, { ...preferences, byCourse });
      if (!next) {
        failure = { reason: `${missing.length === 1 ? 'One preferred course' : `${missing.length} preferred courses`} can’t be scheduled. Fix ${missing.length === 1 ? 'it' : 'them'} below and generate again.`, problems, timeConflicts: [] };
      } else if (!next.schedules.length) {
        let reason = 'No combination fit your preferences. Try widening your time window or changing your preferred courses.';
        if (next.unavailable.length) {
          reason = `${next.unavailable.join(', ')} had no sections that matched your days, time window, and class format.`;
        } else if (next.requiredMinimum > goal) {
          reason = `Your preferred courses need at least ${next.requiredMinimum} credits. Raise the target or remove a preference.`;
        } else if (next.minimumAvailableCredits === null) {
          reason = 'No eligible sections matched your days, time window, and class format.';
        } else if (next.minimumAvailableCredits > goal) {
          reason = `The lowest-credit course that matches your preferences is ${next.minimumAvailableCredits} credits. Raise your credit target.`;
        } else if (next.searchLimited) {
          reason = 'The search reached its limit before it found a fit. Try changing your preferred courses or time window.';
        } else if (next.blockedRequirements.length) {
          reason = `The remaining degree requirements limited which preferred courses could be scheduled together, including ${next.blockedRequirements.join(', ')}.`;
        } else if (next.timeConflicts.length) {
          reason = 'Preferred sections overlap. Try changing a course’s time preferences or removing it from the preferred list.';
        }
        failure = { reason, timeConflicts: next.timeConflicts };
      } else {
        summary = { classes: next.schedules[0].length, options: next.schedules.length };
        const includedCourses = new Set(next.schedules.flat().map(({ code }) => code));
        const confirmations = [...includedCourses].flatMap((code) => {
          const claims = approved[code] ?? [];
          if (!claims.length) return [];
          return Object.entries(eligibleByCode.get(code)?.prerequisiteCodesByCrn ?? {}).flatMap(([crn, allowed]) => {
            const codes = claims.filter((claim) => allowed.includes(claim));
            return codes.length ? [{ crn, codes }] : [];
          });
        });
        generated = { ...next, year: planYear, confirmations };
        const skipped = skippedPlanCourses(next.schedules[0]);
        const byCode = new Map(catalog.map((course) => [course.code, course]));
        const used = next.schedules[0].map(({ code, title, credits: sectionCredits }) => ({
          code, title, credits: sectionCredits, category: byCode.get(code)?.category ?? 'Requirements' as const,
          tags: byCode.get(code)?.genEdTags,
        }));
        if (skipped.length) notice = { skipped, used };
      }
    } catch {
      failure = { reason: 'Something went wrong during generation. Try again.', timeConflicts: [] };
    }
    setGeneration((current) => current ? { ...current, summary, result: generated, failure, notice } : null);
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <span><Link href="/">Home</Link> / Schedule Builder</span>
        <div className={styles.planHeader}>
          <div>
            <h1>Schedule Builder</h1>
          </div>
          {!currentSections.length && <button type="button" className="btn btn-outline-success" disabled={isGenerating}
            onPointerEnter={prefetchManualBuilder} onFocus={prefetchManualBuilder}
            onClick={editInManualBuilder}>Manual Builder</button>}
        </div>
      </header>

      <div className={styles.workspace}>
        <section className={`${styles.panel} ${styles.picker}`} aria-label="Generator preferences">
          <div className={styles.summary}>
            <h2 className={builderStyles.calendarHeading}>Build it for me
              <span className={`${builderStyles.manualInfo} ${builderStyles.manualHint}`}>
                <button type="button" className={builderStyles.manualHintButton} aria-describedby="build-info"
                  aria-label="How the Generator picks classes">
                  <InfoCircle size={16} aria-hidden="true" />
                </button>
                <span id="build-info" role="tooltip" className={`${builderStyles.manualTooltip} ${builderStyles.buildTip}`}>
                  <strong>How this works</strong>
                  <ul>
                    <li>Uses your completed courses in My Profile.</li>
                    <li>Picks classes and sections that fit your preferences.</li>
                    {planYear !== 'graduate' && <li>
                      Suggests Year {planYear} of your degree’s sample plan
                      {graduationYear === planYear ? ', based on your expected graduation.' : graduationYear ? `. Your expected graduation puts you in Year ${graduationYear}.` : '.'}
                    </li>}
                  </ul>
                </span>
              </span>
            </h2>
            <p>{ICS_COURSE_TERM}{profile && ` · ${profile.name}`}</p>
          </div>
          {!profile ? <p><Link href="/auth/signin">Sign in</Link> to generate a schedule.</p> : (
            <>
              <form ref={form} onSubmit={submitGenerate} className={builderStyles.generatorForm}
                onChange={(event) => setPreferenceSummary(summarizePreferences(new FormData(event.currentTarget)))}>
                <fieldset disabled={isGenerating} className={builderStyles.generatorForm}>
                  <div className={styles.filters}>
                    <label>Target credits
                      <input className="form-control" type="number" min={1} max={20} required value={target}
                        onChange={(event) => { setTarget(event.target.value); setMessage(''); }} />
                    </label>
                    <PlanYearPicker year={planYear} samplePlan={profile.samplePlan} planSource={profile.planSource}
                  completedPlanCourses={completedPlanCourses} requirements={requirements} designations={designations} inProgressPlanCourses={sections.map(({ code }) => code)} scheduledDesignations={scheduledDesignations} open={showPlan} disabled={isGenerating} onOpenChange={setShowPlan} onYearChange={(year) => {
                    setChosenYear(year);
                    if (year === 'graduate') setGroup('ICS');
                    setQuery('');
                    setMessage('');
                  }} />
                  </div>
                </fieldset>
                <details className={builderStyles.preferenceDetails}>
                  <summary>
                    <span>Adjust days, times and format</span>
                    <small>{preferenceSummary}</small>
                  </summary>
                <fieldset disabled={isGenerating} className={builderStyles.generatorForm}>
                  <label>Class format
                    <select className="form-select" name="format">
                      <option value="">Any format</option>
                      <option value="In-Person">In person</option>
                      <option>Online</option>
                      <option>Hybrid</option>
                      <option>Online Async</option>
                    </select>
                  </label>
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
                  <label className="text-nowrap" style={{ fontSize: "0.8rem" }}>
                    <input type="checkbox" className={`${builderStyles.scheduleCheckbox} me-1`} checked={ignorePrerequisites}
                      onChange={(event) => setIgnorePrerequisites(event.target.checked)} />
                    Ignore prerequisites (include courses I haven’t qualified for)
                  </label>
                </fieldset>
                </details>
                {planYear !== 'graduate' && !graduationYear && <p className={styles.catalogNote}>
                  Set your expected graduation in <Link href="/profile">My Profile</Link> for a starting year.
                </p>}
                {Number(target) > 20 && <p role="alert" className={builderStyles.stateNote} data-kind="error">You need a credit overload approval to take more than 20 credits.</p>}
                <div className={builderStyles.generateAction} tabIndex={isEarlierYear ? 0 : undefined}
                  role={isEarlierYear ? 'group' : undefined} aria-label={isEarlierYear ? 'Schedule generation' : undefined}
                  aria-describedby={isEarlierYear ? 'earlier-year-generation' : undefined}>
                  <Button type="submit" ref={generateButton} className={builderStyles.generateButton} variant="success"
                    disabled={isEarlierYear || isGenerating || !eligible.length}>Generate Schedule</Button>
                  {isEarlierYear && <span id="earlier-year-generation" role="tooltip" className={builderStyles.generateTooltip}>
                    Your current plan year is Year {currentYear}. Select Year {currentYear} or later to generate a schedule.
                  </span>}
                </div>
                {!isEarlierYear && !eligible.length && <p role="status" className={builderStyles.stateNote} data-kind="empty">
                  No courses are ready to generate for this year. Update your completed courses in <Link href="/profile">My Profile</Link>
                  {' '}or choose a course under Course preferences.
                </p>}
                {message && <p role="alert" className={builderStyles.stateNote} data-kind="error">{message}</p>}
              </form>
              <details className={builderStyles.coursePreferences}>
                <summary>
                  Course preferences
                  <span>{activePreferred.length > 0 ? `${activePreferred.length} preferred` : 'Optional'}</span>
                </summary>
                <div className={builderStyles.coursePreferenceContent}>
                  <p className={styles.catalogNote}>Prefer a course to include it in every generated schedule.</p>
                  {activePreferred.length > 0 && <div>
                    <h3 className="h6 mb-1" id="preferred-courses-title">Preferred courses <small className="text-muted fw-normal">({preferredCredits} of {MAX_CREDITS} credits)</small></h3>
                    <ul className={`${builderStyles.preferredCourses} list-unstyled mb-0`} aria-labelledby="preferred-courses-title">
                      {activePreferred.map(({ code, category, sections: courseSections }) => {
                        const designation = preferredDesignations[code];
                        const group = designation !== undefined ? 'Gen Eds' : category;
                        const tags = designation ? [designation] : group === 'Gen Eds'
                          ? [...new Set(courseSections.flatMap(({ attrCodes }) => attrCodes ?? []))] : [];
                        return (
                          <li className={`${styles.section} ${builderStyles.preferredCourse}`} data-group={group} data-preferred={code} data-leaving={leavingPreferred === code || undefined} key={code}>
                            <div>
                              <strong>{code}</strong>
                              <CourseBadges code={code} category={group} tags={tags} />
                            </div>
                            <div className={styles.controls}>
                              <button type="button" className={styles.changeAction} aria-label={`Edit ${code} preferences`}
                                disabled={isGenerating} onClick={() => editPreferences(code)}>Preferences</button>
                              <button type="button" className={styles.removeAction} aria-label={`Remove preference for ${code}`}
                                disabled={isGenerating || leavingPreferred === code} onClick={() => removePreferred(code)}>Remove</button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>}
                  <div className={`${styles.controls} ${builderStyles.courseGroups}`} role="group" aria-label="Course group">
                    {visibleGroups.map((label) => <button key={label} type="button" data-group={label} aria-pressed={group === label}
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
                  <label className="small">
                    <input type="checkbox" className={`${builderStyles.scheduleCheckbox} me-1`} checked={availableOnly}
                      onChange={(event) => setAvailableOnly(event.target.checked)} />
                    Available only <span className="text-muted">(open seats)</span>
                  </label>
                  {group === recommendedGroup && <p className="small text-muted mb-0">
                    Only shows classes you’re eligible to take, based on your Profile.
                  </p>}
                  {matches.length > 0 ? <ul className={`${styles.results} ${builderStyles.suggestions}`} aria-label="Suggested courses" tabIndex={0}>
                    {matches.map((course) => {
                      const { code, title, reason, category, sections: courseSections, available, prerequisites,
                        genEdTags, sectionsToReview, completed, retakeSections } = course;
                      const selected = preferred.includes(code);
                      const browsingGenEd = group === 'Gen Eds';
                      const recommendationDetails = group === recommendedGroup && (
                        <small className="d-block">
                          {[reason, courseSections.length > 0 && (course.prerequisiteCourses?.some(({ recorded, grade }) => recorded && grade === null)
                            ? 'Uses Profile checklist' : 'Prerequisites met'),
                          courseSections.length > 0 ? `${courseSections.length} open ${courseSections.length === 1 ? 'section' : 'sections'}`
                            : sectionsToReview?.length ? 'Check prerequisites' : 'No open weekday sections'].filter(Boolean).join(' · ')}
                        </small>
                      );
                      const cardGroup = browsingGenEd ? 'Gen Eds' : category;
                      const tags = browsingGenEd || category === 'Gen Eds' ? genEdTags ?? [] : [];
                      const canPrefer = browsingGenEd
                        ? courseSections.some((section) => hasDesignation(section, designation)) : courseSections.length > 0;
                      const badges = <CourseBadges code={code} category={cardGroup} tags={tags} />;
                      if (category !== 'Gen Eds') {
                        const needsReview = !canPrefer && Boolean(sectionsToReview?.length);
                        const canRetake = completed && Boolean(retakeSections?.length || sectionsToReview?.length);
                        const actionName = selected ? 'Remove preference for' : completed ? 'Retake' : 'Prefer';
                        return <li key={code} data-suggestion={code}>
                          <div className={builderStyles.degreeCourseCard} data-group={cardGroup} data-completed={completed}>
                            <div><strong>{code}</strong> · {title}{badges}</div>
                            {completed && <small className="d-block fw-semibold">Already completed</small>}
                            {recommendedForYear(course) && <span className={builderStyles.recommendedBadge}>
                              <StarFill aria-hidden="true" /> Recommended for Year {planYear}
                            </span>}
                            {recommendationDetails}
                            {group === 'Requirements' && <small className="d-block">{reason}</small>}
                            <div className={`${styles.controls} ${builderStyles.degreeCourseActions}`}>
                              <button type="button" className={builderStyles.preferButton} aria-label={`Prerequisites for ${code}`} onClick={() => showPrerequisites(course)}>
                                <InfoCircle aria-hidden="true" /> Prerequisites
                              </button>
                              {(canPrefer || needsReview || canRetake || selected) && <button type="button" className={builderStyles.preferButton} aria-pressed={selected}
                                disabled={isGenerating || (!selected && (confirmedCourses.has(code) || overCreditCap(code)))}
                                title={!selected && overCreditCap(code) ? creditCapMessage : undefined}
                                aria-label={`${actionName} ${code}`}
                                onClick={() => {
                                  if (selected) toggle(code);
                                  else if (completed) setRetakeCourse(course);
                                  else if (needsReview) showPrerequisites(course, true);
                                  else toggle(code);
                                }}>
                                {selected ? 'Preferred' : actionName}
                              </button>}
                              {!available && group !== recommendedGroup && <small>No open weekday sections</small>}
                            </div>
                          </div>
                        </li>;
                      }
                      if (!canPrefer && !selected) {
                        const selectedDesignation = browsingGenEd ? designation : '';
                        const canReview = !completed && sectionsToReview?.some((section) => hasDesignation(section, selectedDesignation));
                        return <li key={code} data-suggestion={code}>
                          <div className={builderStyles.degreeCourseCard} data-group={cardGroup} data-completed={completed}>
                            <div><strong>{code}</strong> · {title}{badges}</div>
                            {completed ? <small className="d-block fw-semibold">Already completed</small> : (
                              <span className={builderStyles.requirementWarning}>
                                {canReview && <ExclamationTriangleFill aria-hidden="true" />}
                                {canReview ? 'Check prerequisites' : 'No open weekday sections'}
                              </span>
                            )}
                            <div className={`${styles.controls} ${builderStyles.degreeCourseActions}`}>
                              {!!prerequisites?.length && <button type="button" className={builderStyles.preferButton} aria-label={`Prerequisites for ${code}`}
                                onClick={() => showPrerequisites(course)}>
                                <InfoCircle aria-hidden="true" /> Prerequisites
                              </button>}
                              {canReview && <button type="button" className={builderStyles.preferButton} aria-label={`Prefer ${code}`}
                                disabled={isGenerating || confirmedCourses.has(code)}
                                onClick={() => setGenEdReview({ code, designation: selectedDesignation })}>Prefer</button>}
                            </div>
                          </div>
                        </li>;
                      }
                      return <li key={code} data-suggestion={code}>
                        <button type="button" data-group={cardGroup} aria-pressed={selected} disabled={isGenerating || (!selected && overCreditCap(code))}
                          title={!selected && overCreditCap(code) ? creditCapMessage : undefined} onClick={() => toggle(code, browsingGenEd ? designation : undefined)}
                          aria-label={`${selected ? 'Remove preference for' : 'Prefer'} ${code}`}>
                          <strong>{code}</strong> · {title}
                          {badges}
                          {recommendationDetails}
                        </button>
                      </li>;
                    })}
                  </ul> : <p role="status" className={builderStyles.stateNote} data-kind="empty">
                    {query.trim() ? 'No matching courses.'
                      : group === 'Requirements' ? 'No remaining requirements listed for this year.'
                        : group === 'Gen Eds' ? 'No courses with this designation.'
                          : group === 'ICS' ? 'No ICS courses listed for this plan.'
                            : 'No recommended courses for this plan.'}
                  </p>}
                </div>
              </details>
            </>
          )}
        </section>

        <section className={styles.panel} aria-label="Schedule preview">
          <div className={styles.planHeader}>
            <div className={styles.summary}>
              <h2>Weekly calendar</h2>
              {visibleResult && <div className={styles.summaryMeta}>
                <p>{schedulePlanYearLabel(visibleResult.year)}</p>
                <span className={styles.creditsBadge} aria-live="polite">{credits} of {visibleResult.target} target credits</span>
              </div>}
              {!visibleResult && sections.length > 0 && <div className={styles.summaryMeta}>
                <p>From Manual Builder</p>
                <span className={styles.creditsBadge} aria-live="polite">{credits} credits</span>
              </div>}
            </div>
            <div className={`${styles.saveArea} ${builderStyles.scheduleActions}`}>
              {sections.length > 0 && <button type="button" ref={manualButton} data-highlight={highlightManual}
                className={`btn btn-outline-success ${builderStyles.manualAction}`}
                onPointerEnter={prefetchManualBuilder} onFocus={prefetchManualBuilder}
                onClick={editInManualBuilder} aria-label="Edit in Manual Builder" aria-describedby="manual-builder-info">
                <span>Edit in Manual Builder</span>
                <span className={builderStyles.manualInfo}>
                  <InfoCircle size={16} aria-hidden="true" />
                  <span id="manual-builder-info" role="tooltip" className={builderStyles.manualTooltip}>
                    Open this schedule with its sections selected. Add classes, swap sections, or remove classes,
                    then save when you’re ready.
                  </span>
                </span>
              </button>}
              <ScheduleSave key={key} term={ICS_COURSE_TERM} crns={crns} confirmations={confirmations}
                prerequisiteDraft={activeDraft} disabled={!sections.length || isGenerating} reveal="beside" buttonRef={saveButton}
                onSaved={() => setSavedOptions((current) => new Set(current).add(key))} />
            </div>
          </div>
          {!result && draftNotice && <p className={builderStyles.stateNote} data-kind="warn" role="alert">{draftNotice}</p>}
          {!sections.length && !isGenerating && <p className={builderStyles.stateNote} data-kind="empty">
            Choose your preferences and press Generate Schedule to see your schedule.
          </p>}
          <WeeklyCalendar sections={sections} />
          {visibleResult && visibleResult.schedules.length > 1 && <div className={styles.controls} aria-label="Schedule options">
            <button type="button" disabled={option === 0 || isGenerating} onClick={() => setOption(option - 1)}>‹ Previous</button>
            <span aria-live="polite" className="small">{option + 1} of {visibleResult.schedules.length} options</span>
            <button type="button" disabled={option === visibleResult.schedules.length - 1 || isGenerating}
              onClick={() => setOption(option + 1)}>Next ›</button>
          </div>}
          {sections.length > 0 && <>
            <h2 className={builderStyles.calendarHeading}>Selected sections
              {sections.length > 0 && <span className={`${builderStyles.manualInfo} ${builderStyles.manualHint}`}>
              <button type="button" className={builderStyles.manualHintButton} aria-describedby="manual-mode-hint"
                aria-label="Want to change this schedule? Go to Edit in Manual Builder" onClick={showManualButton}>
                <InfoCircle size={16} aria-hidden="true" />
              </button>
              <span id="manual-mode-hint" role="tooltip" className={builderStyles.manualTooltip}>
                Want to make changes or add classes manually? Try manual mode. Click to jump to Edit in Manual Builder.
              </span>
            </span>}
            </h2>
            <ul className={builderStyles.sectionRows}>
              {sections.map((section, index) => <SectionRow key={section.crn} code={section.code} title={section.title}
                actions={<span className={builderStyles.whyChosen}>
                  <button type="button" className={builderStyles.manualHintButton} aria-label={`Why was ${section.code} chosen?`} aria-describedby={`why-${section.crn}`}>
                    <InfoCircle size={16} aria-hidden="true" />
                  </button>
                  <span id={`why-${section.crn}`} role="tooltip" className={builderStyles.whyChosenTip}>
                    <strong className="d-block">Why was this chosen?</strong>{whyChosen(section)}
                  </span>
                </span>}
                heading={`${section.code} · Section ${section.section ?? section.crn}`} credits={section.credits} color={colorAt(index)}
                time={section.schedule?.split(' + ')[0].split(',')[0]} open={openSection === section.crn}
                onToggle={() => setOpenSection(openSection === section.crn ? null : section.crn)}>
                <dl className={builderStyles.sectionFacts}>
                  <dt>CRN</dt><dd>{section.crn}</dd>
                  <dt>Format</dt><dd>{courseParticipation(section)}</dd>
                  <dt>Credits</dt><dd>{section.credits}</dd>
                  {section.schedule && <><dt>Meets</dt><dd>{section.schedule}</dd></>}
                  {section.faculty && <><dt>Instructor</dt><dd>{section.faculty}</dd></>}
                  {section.seatsOpen !== undefined && <><dt>Open seats</dt><dd>{section.seatsOpen}</dd></>}
                  {!!section.attrCodes?.length && <><dt>Tags</dt><dd>{section.attrCodes.join(' · ')}</dd></>}
                </dl>
                {section.description && <p className={builderStyles.sectionDescription}>{section.description}</p>}
              </SectionRow>)}
            </ul>
          </>}
          {visibleResult && credits < visibleResult.target && <p className="small" role="status">
            {visibleResult.searchLimited ? 'Below your target.' : 'Closest fit under your target.'}
          </p>}
        </section>
      </div>

      <Modal show={generation?.show ?? false} centered backdrop="static" keyboard={false} restoreFocus={false}
        aria-labelledby="schedule-generation-title" className={builderStyles.generationModal}
        dialogClassName={builderStyles.generationDialog}
        onExited={() => {
          if (generation?.result) {
            setResult(generation.result);
            setOption(0);
          }
          if (generation?.failure) setGenerationFailure({ ...generation.failure, show: true });
          else if (generation?.notice) setGenerationNotice(generation.notice);
          else restoreGenerateFocus.current = true;
          setGeneration(null);
        }}>
        <Modal.Title as="h2" id="schedule-generation-title" className="visually-hidden">Generating schedule</Modal.Title>
        <Modal.Body className={builderStyles.generationBody}>
          {generation?.barGone && generation.summary ? (
            <div className={builderStyles.generationStatus} role="status">
              {generation.failure ? <>
                <ExclamationTriangleFill className="text-warning" size={32} aria-hidden="true" />
                <strong className="fs-5">No schedules generated</strong>
              </> : <>
                <CheckCircleFill className="text-success" size={32} aria-hidden="true" />
                <strong className="fs-5 text-success">Success!</strong>
                <strong>{generation.summary.classes} {generation.summary.classes === 1 ? 'class' : 'classes'} in the first schedule</strong>
                <span>{generation.summary.options} {generation.summary.options === 1 ? 'schedule option' : 'schedule options'} generated</span>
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

      <Modal show={generationNotice !== null} centered scrollable restoreFocus={false} aria-labelledby="generation-notice-title"
        className={builderStyles.noticeModal} dialogClassName={builderStyles.noticeDialog}
        onHide={() => setGenerationNotice(null)} onExited={() => { restoreGenerateFocus.current = true; }}>
        <Modal.Header closeButton className={builderStyles.noticeHeader}>
          <div>
            <Modal.Title as="h2" id="generation-notice-title" className={builderStyles.noticeTitle}>
              Some Year {planYear} plan courses weren’t scheduled
            </Modal.Title>
            <p className={builderStyles.noticeIntro}>Here’s what the Generator tried first, and how you can fix it.</p>
          </div>
        </Modal.Header>
        {generationNotice && <Modal.Body className={builderStyles.noticeBody}>
          <section className={`${builderStyles.noticePanel} ${builderStyles.noticePlain}`} data-kind="skipped" aria-labelledby="notice-skipped">
            <h3 className={builderStyles.noticePanelTitle} id="notice-skipped">Tried to schedule</h3>
            <DepartmentGroups courses={generationNotice.skipped} mixed={mixedDepartments} action={(code) => {
              const course = catalog.find((item) => item.code === code);
              return course && !preferred.includes(code) ? <button type="button" className={`btn btn-sm ${builderStyles.noticeButton}`}
                onClick={() => { setGenerationNotice(null); setOfferFor(code); showPrerequisites(course, true); }}>Add as preference</button> : null;
            }} />
          </section>
          <h3 className={builderStyles.noticePanelTitle}>How to fix it</h3>
          <ol className="small mb-0">
            <li>Mark finished prerequisites as completed in <Link href="/profile" target="_blank" rel="noopener" onClick={() => setProfileOpened(true)}>My Profile</Link>, then generate again.</li>
            <li>Or add a course as a preference to confirm you meet its prerequisites.</li>
            <li>Or pick sections yourself in the Manual Builder.</li>
          </ol>
        </Modal.Body>}
        <Modal.Footer className={builderStyles.noticeFooter}>
          <Button className={builderStyles.noticeButton} onClick={() => setGenerationNotice(null)}>Got it</Button>
        </Modal.Footer>
      </Modal>

      <Modal show={offerGenerate !== null} centered aria-labelledby="offer-generate-title" onHide={() => setOfferGenerate(null)}
        className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`}>
        <Modal.Header closeButton className={builderStyles.noticeHeader}>
          <Modal.Title as="h2" id="offer-generate-title" className={builderStyles.noticeTitle}>Generate a schedule now?</Modal.Title>
        </Modal.Header>
        <Modal.Body className={builderStyles.noticeBody}>
          <p><strong>{offerGenerate}</strong> is now one of your preferred courses. Generate a new schedule with it?</p>
          <p className={builderStyles.noticeSub}>Preferred courses: {preferred.join(', ')}</p>
        </Modal.Body>
        <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
          <button type="button" className="btn btn-outline-secondary" onClick={() => setOfferGenerate(null)}>No</button>
          <Button className={builderStyles.noticeButton} onClick={() => { setOfferGenerate(null); form.current?.requestSubmit(); }}>Yes, generate</Button>
        </Modal.Footer>
      </Modal>

      <Modal show={generationFailure?.show ?? false} centered scrollable backdrop="static" keyboard={false}
        restoreFocus={false} aria-labelledby="generation-failure-title"
        className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`} dialogClassName={builderStyles.noticeWide}
        onHide={() => setGenerationFailure((current) => current ? { ...current, show: false } : null)}
        onExited={() => {
          restoreGenerateFocus.current = true;
          setGenerationFailure(null);
        }}>
        <Modal.Header closeButton className={builderStyles.noticeHeader}>
          <Modal.Title as="h2" id="generation-failure-title" className={builderStyles.noticeTitle}>No schedule generated</Modal.Title>
        </Modal.Header>
        {generationFailure && <Modal.Body className={builderStyles.noticeBody}>
          <p className={builderStyles.noticeCallout} data-kind="warn" role="alert">
            <ExclamationTriangleFill className="me-2" aria-hidden="true" />{generationFailure.reason}
          </p>
          {!!generationFailure.problems?.length && <section className={`${builderStyles.noticePanel} ${builderStyles.noticePlain}`} aria-labelledby="failure-problems">
            <h3 className={builderStyles.noticePanelTitle} id="failure-problems">What to fix</h3>
            <ul className={builderStyles.noticeList}>
              {generationFailure.problems.map(({ code, reason, fix }) => (
                <li className={builderStyles.noticeItem} key={code}>
                  <span><span className={builderStyles.noticeCode}>{code}</span> {reason}</span>
                  <span className="d-block small">{fix}</span>
                </li>
              ))}
            </ul>
          </section>}
          {generationFailure.timeConflicts.length > 0 && <section className={`${builderStyles.noticePanel} ${builderStyles.noticePlain}`} aria-labelledby="failure-conflicts">
            <h3 className={builderStyles.noticePanelTitle} id="failure-conflicts">Overlapping section times</h3>
            <ul className={builderStyles.noticeList}>
              {generationFailure.timeConflicts.map(({ days: sharedDays, first, second }) => (
                <li className={builderStyles.noticeItem} key={JSON.stringify([sharedDays, first, second])}>
                  <span className={builderStyles.noticeCode}>{sharedDays.join(' / ')}</span>
                  {[first, second].map(({ code, crn, section, start, end }) => (
                    <span key={crn} className={builderStyles.noticeLine}>
                      <span><span className={builderStyles.noticeCode}>{code}</span> · Section {section ?? crn}</span>
                      <span className={builderStyles.noticeCredits}>{formatTime(start)}–{formatTime(end)}</span>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </section>}
        </Modal.Body>}
        <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
          <Button className={builderStyles.noticeButton}
            onClick={() => setGenerationFailure((current) => current ? { ...current, show: false } : null)}>Got it</Button>
        </Modal.Footer>
      </Modal>

      {genEdReview && genEdReviewCourse && (
        <Modal show centered scrollable className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`}
          dialogClassName={builderStyles.noticeWide} onHide={() => setGenEdReview(null)} aria-labelledby="gen-ed-preference-title">
          <Modal.Header closeButton className={builderStyles.noticeHeader}>
            <Modal.Title as="h2" id="gen-ed-preference-title" className={builderStyles.noticeTitle}>Prefer {genEdReviewCourse.code}?</Modal.Title>
          </Modal.Header>
          <Modal.Body className={builderStyles.noticeBody}>
            <p className={builderStyles.noticeCallout} data-kind="warn">
              <ExclamationTriangleFill className="me-2" aria-hidden="true" />
              Check the prerequisites and enrollment restrictions in STAR before registering for this course.
            </p>
            <div className={builderStyles.noticeColumns}>
              {!!genEdReviewRequirements?.length && <section className={builderStyles.noticePanel} data-kind="used" aria-labelledby="gen-ed-requirements">
                <h3 className={builderStyles.noticePanelTitle} id="gen-ed-requirements">Requirements</h3>
                <ul className={builderStyles.noticeList}>
                  {genEdReviewRequirements.map((requirement) => <li className={builderStyles.noticeItem} key={requirement}>{requirement}</li>)}
                </ul>
              </section>}
              <section className={builderStyles.noticePanel} data-kind="used">
                <h3 className={builderStyles.noticePanelTitle}>Your schedule</h3>
                <p className="mb-0">Add this course as a preference for your generated schedule?</p>
              </section>
            </div>
          </Modal.Body>
          <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
            <Button variant="outline-secondary" onClick={() => setGenEdReview(null)}>Cancel</Button>
            <Button className={builderStyles.noticeWarn} onClick={confirmGenEdPreference}>Prefer anyway</Button>
          </Modal.Footer>
        </Modal>
      )}

      {retakeCourse && <Modal show centered className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`}
        dialogClassName={builderStyles.noticeWide} onHide={() => setRetakeCourse(null)} aria-labelledby="retake-title">
        <Modal.Header closeButton className={builderStyles.noticeHeader}>
          <Modal.Title as="h2" id="retake-title" className={builderStyles.noticeTitle}>Retake {retakeCourse.code}?</Modal.Title>
        </Modal.Header>
        <Modal.Body className={builderStyles.noticeBody}>
          <section className={builderStyles.noticePanel} data-kind="used">
            <h3 className={builderStyles.noticePanelTitle}>Already completed</h3>
            <p className="mb-0">My Profile already lists this course as completed. Do you want to include it in your next generated schedule?</p>
          </section>
        </Modal.Body>
        <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
          <Button variant="outline-secondary" onClick={() => setRetakeCourse(null)}>Cancel</Button>
          <Button className={builderStyles.noticeButton} onClick={confirmRetake}>Prefer retake</Button>
        </Modal.Footer>
      </Modal>}

      {confirmIgnore && <Modal show centered className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`}
        onHide={() => setConfirmIgnore(false)} aria-labelledby="ignore-prerequisites-title">
        <Modal.Header closeButton className={builderStyles.noticeHeader}>
          <Modal.Title as="h2" id="ignore-prerequisites-title" className={builderStyles.noticeTitle}>Generate without checking prerequisites?</Modal.Title>
        </Modal.Header>
        <Modal.Body className={builderStyles.noticeBody}>
          Are you sure? The Generator will include courses whose prerequisites aren’t recorded in My Profile, and STAR may
          block you from registering for them. Check each course’s prerequisites before you enroll.
        </Modal.Body>
        <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
          <Button variant="outline-secondary" onClick={() => setConfirmIgnore(false)}>Cancel</Button>
          <Button variant="warning" onClick={() => {
            setConfirmIgnore(false);
            if (form.current) void generate(form.current);
          }}>Generate anyway</Button>
        </Modal.Footer>
      </Modal>}
      {prerequisiteDialog && dialogCourse && <Modal show centered scrollable className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`}
        dialogClassName={builderStyles.noticeWide} onHide={closePrerequisites} aria-labelledby="prerequisite-title">
        <Modal.Header closeButton className={builderStyles.noticeHeader}>
          <Modal.Title as="h2" id="prerequisite-title" className={builderStyles.noticeTitle}>
            {prerequisiteDialog.stage === 'override'
              ? `Add ${dialogCourse.code} without confirmed prerequisites?`
              : `${dialogCourse.code} prerequisites`}
          </Modal.Title>
        </Modal.Header>
        {prerequisiteDialog.stage === 'override' ? <>
          <Modal.Body className={builderStyles.noticeBody}>
            <section className={builderStyles.noticePanel} data-kind="skipped">
              <h3 className={builderStyles.noticePanelTitle}>Before you add it</h3>
              <p className="mb-0">
                Are you sure you want to prefer this course? STAR may prevent you from registering if you don’t meet its prerequisites.
              </p>
            </section>
          </Modal.Body>
          <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
            <Button variant="outline-secondary"
              onClick={() => setPrerequisiteDialog({ ...prerequisiteDialog, stage: 'prefer' })}>Review prerequisites</Button>
            <Button className={builderStyles.noticeDanger} onClick={confirmPreference}>Add anyway</Button>
          </Modal.Footer>
        </> : <>
          <Modal.Body className={builderStyles.noticeBody}>
            {prerequisiteDialog.stage === 'prefer' && !verifiedInProfile && (
              canAddPreference
                ? <p className={builderStyles.noticeCallout} data-kind="ok">Check STAR for any grade or placement requirements before registering.</p>
                : <p className={builderStyles.noticeCallout} data-kind="warn" role="alert">
                  {missingPrerequisites.length
                    ? `${dialogCourse.code} lists ${missingPrerequisites.map(({ code }) => code).join(', ')}. ${missingPrerequisites.length === 1 ? 'That course isn’t' : 'Those courses aren’t'} on your completed-course list.`
                    : 'Your prerequisites are still unverified.'}
                </p>
            )}
            {ungradedPrerequisites.length > 0 && <p className={builderStyles.noticeCallout} data-kind="warn">
              {ungradedPrerequisites.map(({ code }) => code).join(', ')} {ungradedPrerequisites.length === 1 ? 'is' : 'are'} checked in My Profile with no grade.
              Confirm you earned the minimum grade listed below before registering.
            </p>}
            <div className={builderStyles.noticeColumns}>
              <section className={`${builderStyles.noticePanel} ${builderStyles.noticePlain}`} data-kind="used" aria-labelledby="prerequisite-list">
                <h3 className={builderStyles.noticePanelTitle} id="prerequisite-list">Prerequisites</h3>
                {dialogCourse.prerequisites?.length ? <ul className={builderStyles.noticeList}>
                  {dialogCourse.prerequisites.map((text) => <li className={builderStyles.noticeItem} key={text}>{text}</li>)}
                </ul> : <p className="mb-0">{dialogCourse.sections.length || dialogCourse.sectionsToReview?.length || dialogCourse.retakeSections?.length
                  ? 'No prerequisites are listed for this course.'
                  : `${dialogCourse.code} isn’t offered in ${ICS_COURSE_TERM}, so its prerequisites aren’t in this term’s catalog data. Check the UH Mānoa catalog.`}</p>}
                {(() => {
                  const recorded = dialogCourse.prerequisiteCourses?.filter(({ recorded: isRecorded }) => isRecorded) ?? [];
                  return <p className={builderStyles.noticeSub}>{recorded.length
                    ? `Recorded in My Profile: ${recorded.map(({ code, grade }) => `${code} (${grade ?? 'no grade recorded'})`).join(', ')}`
                    : 'No listed prerequisite courses are recorded.'}</p>;
                })()}
              </section>
              <section className={builderStyles.noticePanel} data-kind="used" aria-label="Completed courses">
                {prerequisiteDialog.stage === 'prefer' && !verifiedInProfile && missingPrerequisites.length > 0 && <fieldset className="mb-2">
                  <legend className={builderStyles.noticePanelTitle}>Which have you completed with the required grades?</legend>
                  {missingPrerequisites.map(({ code }) => (
                    <label key={code} className="d-block">
                      <input type="checkbox" className={`${builderStyles.scheduleCheckbox} me-2`} checked={claimedCodes.includes(code)}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setClaimedCodes((current) => checked ? [...current, code] : current.filter((claim) => claim !== code));
                        }} />
                      {code}
                    </label>
                  ))}
                  <p className="small mt-2 mb-0">Checked courses are added to My Profile when you save a schedule that uses them as prerequisites.</p>
                </fieldset>}
                <p className="mb-0 small">
                  Want to update your completed courses? Go to{' '}
                  <Link href="/profile" target="_blank" rel="noopener"
                    onClick={() => setProfileOpened(true)}>My Profile</Link>.
                </p>
                {profileOpened && prerequisiteDialog.stage === 'prefer' && (
                  <Button variant="link" className="p-0 text-start small" onClick={() => router.refresh()}>
                    Refresh completed courses
                  </Button>
                )}
              </section>
            </div>
          </Modal.Body>
          <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
            <Button variant="outline-secondary" onClick={closePrerequisites}>
              {prerequisiteDialog.stage === 'prefer' ? 'Cancel' : 'Close'}
            </Button>
            {prerequisiteDialog.stage === 'prefer' && (
              <Button className={canAddPreference ? builderStyles.noticeButton : builderStyles.noticeWarn} onClick={confirmPreference}>
                {canAddPreference ? 'Add' : 'Add with warning'}
              </Button>
            )}
          </Modal.Footer>
        </>}
      </Modal>}

      {editing && <CoursePreferencesModal key={editing.code} code={editing.code} dataTerm={ICS_COURSE_TERM}
        weekdays={days} sections={eligible.find(({ code }) => code === editing.code)?.sections}
        preferences={editing.preferences}
        onClose={() => setEditing(null)} onApply={(preferences) => {
          setByCourse((current) => ({ ...current, [editing.code]: preferences }));
          setEditing(null);
        }} />}

      <Modal show={warning.show} onHide={warning.stay} centered aria-labelledby="leave-builder-title"
        className={`${builderStyles.noticeModal} ${builderStyles.noticeCompact}`}
        onExited={() => {
          if (saveWhenClosed.current) {
            saveWhenClosed.current = false;
            saveButton.current?.click();
          }
        }}>
        <Modal.Header closeButton className={builderStyles.noticeHeader}>
          <Modal.Title as="h2" id="leave-builder-title" className={builderStyles.noticeTitle}>Leave without saving?</Modal.Title>
        </Modal.Header>
        <Modal.Body className={builderStyles.noticeBody}>Leaving the Builder clears your generated options. You’ll need to generate them again when you return.</Modal.Body>
        <Modal.Footer className={`${builderStyles.noticeFooter} ${builderStyles.noticeActions}`}>
          <button type="button" className="btn btn-outline-secondary" onClick={warning.leave}>Leave Builder</button>
          <button type="button" className={`btn ${builderStyles.noticeButton}`}
            onClick={() => { saveWhenClosed.current = true; warning.stay(); }}>Stay and save</button>
        </Modal.Footer>
      </Modal>
    </main>
  );
}
