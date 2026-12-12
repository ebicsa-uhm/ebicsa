import { courseParticipation, courseStatus, icsCourses as legacyCourses } from '../data/icsCourses';
import { catalogTerm, icsCourses } from '../data/generated-ics-courses';
import type { CourseStatus, IcsCourse } from '../data/icsCourses';
import type { Recommendation } from './schedule-recommendations';
import { termLabel } from './catalog-term';

const dayNames = {
  M: 'Mon',
  T: 'Tue',
  W: 'Wed',
  R: 'Thu',
  F: 'Fri',
  S: 'Sat',
  U: 'Sun',
} as const;
export const planYears = [1, 2, 3, 4] as const;
export type PlanYear = (typeof planYears)[number];
export const schedulePlanYears = [...planYears, 'graduate'] as const;
export type SchedulePlanYear = (typeof schedulePlanYears)[number];
// Derived from the published catalog's Banner term so saved schedules'
// plannedTerm always matches the data (e.g. 202730 -> "Spring 2027").
export const ICS_COURSE_TERM = termLabel(catalogTerm);

const termStarts = [
  { season: 'Spring', month: 0 },
  { season: 'Summer', month: 4 },
  { season: 'Fall', month: 7 },
];

const hawaiiMonth = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Pacific/Honolulu',
  year: 'numeric',
  month: 'numeric',
});

export function currentScheduleMonth() {
  const [month, year] = hawaiiMonth.format(new Date()).split('/').map(Number);
  return year * 12 + month - 1;
}

export function isPastScheduleTerm(plannedTerm: string, currentMonth: number) {
  const match = /^(spring|summer|fall)-(\d{4})$/.exec(plannedTerm);
  if (!match) return false;
  const season = termStarts.findIndex((term) => term.season.toLowerCase() === match[1]);
  const nextStart = Number(match[2]) * 12 + (termStarts[season + 1]?.month ?? 12);
  return currentMonth >= nextStart;
}

export function scheduleTerms(currentMonth: number | null) {
  if (currentMonth === null) return [ICS_COURSE_TERM];

  const firstYear = Math.floor(currentMonth / 12);
  const terms: string[] = [];

  // Approximate term boundaries for planning. Actual meeting data is loaded separately.
  for (let year = firstYear; year <= firstYear + 2; year += 1) {
    termStarts.forEach(({ season, month }, index) => {
      const firstMonth = year * 12 + month;
      const nextTermMonth = year * 12 + (termStarts[index + 1]?.month ?? 12);

      if (nextTermMonth > currentMonth && firstMonth <= currentMonth + 24) {
        terms.push(`${season} ${year}`);
      }
    });
  }

  return terms;
}

type Meeting = { days: string[]; start: number; end: number };
type Section = IcsCourse & { crn: string; meetings: Meeting[] };

const courseOptions = Array.from(
  new Map([...legacyCourses, ...icsCourses].map(({ code, title }) => [code, { code, title }])).values(),
).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

function normalizeSearch(value: string) {
  return value.toLowerCase().replace(/\s+/g, '');
}

export function searchCourses(
  query: string, selected: string[], semester: string, category: CourseStatus | '', includeUnavailable: boolean,
) {
  const search = normalizeSearch(query);
  const sections = sectionsByTerm.get(semester);
  const offered = sections && new Set(openSections(sections).map(({ code }) => code));

  return courseOptions.flatMap(({ code, title }) => {
    const unavailable = offered !== undefined && !offered.has(code);
    const status = courseStatus(code);
    const matchesCategory = !category || category === status || (category === 'Undergraduate' && status === 'Core');
    if (selected.includes(code) || !matchesCategory || (unavailable && !includeUnavailable)) return [];
    if (!normalizeSearch(code).includes(search) && !normalizeSearch(title).includes(search)) return [];
    return [{ code, title, unavailable }];
  });
}

function minutes(time: string, period: string) {
  const [hour, minute] = time.split(':').map(Number);
  return (hour % 12 + (period === 'PM' ? 12 : 0)) * 60 + minute;
}

export function parseSection(course: IcsCourse): Section | null {
  if (!course.crn || !course.schedule) return null;

  const meetings: Meeting[] = [];

  for (const part of course.schedule.split(' + ')) {
    if (part === 'Online async' || part === 'TBA') continue;
    // One-time dated meetings (exams, reviews) don't recur weekly, so they
    // can't conflict with a weekly schedule — skip them.
    if (/\d{4}-\d{2}-\d{2}/.test(part)) continue;

    const match = /^([MTWRFSU]+) ((?:1[0-2]|[1-9]):[0-5]\d) (AM|PM) - ((?:1[0-2]|[1-9]):[0-5]\d) (AM|PM)(?:,|$)/.exec(part);
    if (!match) return null;

    const [, days, startTime, startPeriod, endTime, endPeriod] = match;
    const start = minutes(startTime, startPeriod);
    const end = minutes(endTime, endPeriod);
    if (end <= start) return null;

    meetings.push({
      days: Array.from(days, (day) => dayNames[day as keyof typeof dayNames]),
      start,
      end,
    });
  }

  return { ...course, crn: course.crn, meetings };
}

const sectionsByTerm = new Map<string, IcsCourse[]>([
  [ICS_COURSE_TERM, icsCourses],
]);

function openSections(sections: IcsCourse[]) {
  return sections.filter((section) => !section.closed && section.crn);
}

export function coursePreferenceOptions(code: string, term: string, recommended?: IcsCourse[]) {
  const listed = recommended ?? (sectionsByTerm.get(term) ?? []).filter((section) => section.code === code);
  const daysByFormat = new Map<string, Set<string>>();
  for (const course of openSections(listed)) {
    const section = parseSection(course);
    if (!section) continue;
    const format = courseParticipation(course);
    const days = daysByFormat.get(format) ?? new Set<string>();
    for (const meeting of section.meetings) {
      for (const day of meeting.days) days.add(day);
    }
    daysByFormat.set(format, days);
  }
  return daysByFormat;
}

export function hasScheduleData(term: string) {
  return Boolean(sectionsByTerm.get(term)?.some((course) => !course.closed && course.crn));
}

function overlaps(a: Meeting, b: Meeting) {
  return a.start < b.end
    && b.start < a.end
    && a.days.some((day) => b.days.includes(day));
}

const RESULT_LIMIT = 8;
// Collect a wider pool of equally good (credits) schedules so ranking can choose among them,
// instead of returning the first few the search happened to reach.
const POOL_LIMIT = 150;

// Lower is better: fewer campus days, shorter gaps between classes, and fewer very early or late classes.
export function scheduleQuality(sections: { meetings: Meeting[] }[]) {
  const byDay = new Map<string, Meeting[]>();
  for (const { meetings } of sections) {
    for (const meeting of meetings) {
      for (const day of meeting.days) byDay.set(day, [...(byDay.get(day) ?? []), meeting]);
    }
  }
  let penalty = 0;
  for (const dayMeetings of byDay.values()) {
    dayMeetings.sort((a, b) => a.start - b.start);
    penalty += 2; // each campus day
    for (let index = 1; index < dayMeetings.length; index += 1) {
      penalty += Math.max(0, dayMeetings[index].start - dayMeetings[index - 1].end) / 60 * 1.5;
    }
    if (dayMeetings[0].start < 9 * 60) penalty += 1;
    if (Math.max(...dayMeetings.map(({ end }) => end)) > 18 * 60) penalty += 1;
  }
  return penalty;
}

// Best-ranked first, but skip near-duplicates (differing by one section) while distinct options remain.
function rankSchedules(pool: Section[][]) {
  const ranked = pool.map((schedule) => ({ schedule, penalty: scheduleQuality(schedule) }))
    .sort((a, b) => a.penalty - b.penalty).map(({ schedule }) => schedule);
  const distinct = (a: Section[], b: Section[]) => a.filter(({ crn }) => !b.some((other) => other.crn === crn)).length >= 2;
  const picked: Section[][] = [];
  for (const schedule of ranked) {
    if (picked.length < RESULT_LIMIT && picked.every((other) => distinct(schedule, other))) picked.push(schedule);
  }
  for (const schedule of ranked) {
    if (picked.length < RESULT_LIMIT && !picked.includes(schedule)) picked.push(schedule);
  }
  return picked;
}

export type CoursePreferences = {
  days?: string[];
  format?: string;
  start?: number;
  end?: number;
};

type SchedulePreferences = {
  days: string[];
  start: number;
  end: number;
  format: string;
  byCourse?: Record<string, CoursePreferences | undefined>;
};

type ConflictMeeting = Pick<Section, 'code' | 'crn' | 'section'> & Pick<Meeting, 'start' | 'end'>;
type ScheduleTimeConflict = { days: string[]; first: ConflictMeeting; second: ConflictMeeting };

export function generateRecommendedSchedules(
  recommendations: Recommendation[],
  required: string[],
  target: number,
  limits: Record<string, number>,
  preferences: SchedulePreferences,
) {
  const choices = recommendations.map(({ code, sections, limits: groups, category }, priority) => {
    const override = preferences.byCourse?.[code];
    const days = override?.days ?? preferences.days;
    const start = override?.start ?? preferences.start;
    const end = override?.end ?? preferences.end;
    const format = override?.format ?? preferences.format;
    const matches = sections.map(parseSection).filter((section): section is Section => (
      section !== null && Number(section.credits) > 0 && (!format || courseParticipation(section) === format)
      && section.meetings.every((meeting) => meeting.start >= start && meeting.end <= end
        && meeting.days.every((day) => days.includes(day)))
    ));
    // Sample-plan courses outrank Gen Ed fillers, which only fit around them.
    return { code, groups, matches, priority, required: required.includes(code), plan: category !== 'Gen Eds' };
  });
  const unavailable = required.filter((code) => !choices.some((choice) => choice.code === code && choice.matches.length));
  const requiredMinimum = choices.filter((choice) => choice.required && choice.matches.length)
    .reduce((sum, choice) => sum + Math.min(...choice.matches.map((section) => Number(section.credits))), 0);
  const candidates = choices.filter((choice) => choice.matches.length)
    .sort((a, b) => Number(b.required) - Number(a.required) || Number(b.plan) - Number(a.plan) || a.priority - b.priority);
  const requiredCount = required.length;
  const counts: Record<string, number> = {};
  const picked: Section[] = [];
  const meetings: Meeting[] = [];
  const result: Section[][] = [];
  let best = 0;
  let checked = 0;
  const limit = 30000;
  const timeConflicts = new Map<string, ScheduleTimeConflict>();
  const blockedRequirements = new Set<string>();
  const maximumRemaining = new Array<number>(candidates.length + 1).fill(0);
  const planRemaining = new Array<number>(candidates.length + 1).fill(0);
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const most = Math.max(...candidates[index].matches.map((section) => Number(section.credits)));
    maximumRemaining[index] = maximumRemaining[index + 1] + most;
    planRemaining[index] = planRemaining[index + 1] + (candidates[index].plan ? most : 0);
  }
  let bestPlan = 0;

  function recordConflicts(section: Section) {
    const toConflictMeeting = ({ code, crn, section: number }: Section, { start, end }: Meeting) => (
      { code, crn, section: number, start, end }
    );
    for (const prior of picked) {
      for (const earlier of prior.meetings) {
        for (const later of section.meetings) {
          if (!overlaps(earlier, later)) continue;
          const days = earlier.days.filter((day) => later.days.includes(day));
          const first = toConflictMeeting(prior, earlier);
          const second = toConflictMeeting(section, later);
          const key = JSON.stringify([days, first, second]);
          if (timeConflicts.has(key)) continue;
          timeConflicts.set(key, { days, first, second });
        }
      }
    }
  }

  // Schedules rank by sample-plan credits first, then by total credits.
  function visit(index: number, credits: number, plan: number, changed: boolean) {
    if (checked >= limit || (best === target && result.length >= POOL_LIMIT)) return;
    checked += 1;
    if (credits > target || plan + planRemaining[index] < bestPlan) return;
    if (plan + planRemaining[index] === bestPlan && credits + maximumRemaining[index] < best) return;
    if (changed && index >= requiredCount && credits > 0 && (plan > bestPlan || (plan === bestPlan && credits >= best))) {
      if (plan > bestPlan || credits > best) {
        bestPlan = plan;
        best = credits;
        result.length = 0;
      }
      if (result.length < POOL_LIMIT) result.push([...picked]);
    }
    if (index === candidates.length || credits === target) return;

    const choice = candidates[index];
    if (choice.groups.every((group) => (counts[group] ?? 0) < limits[group])) {
      for (const group of choice.groups) counts[group] = (counts[group] ?? 0) + 1;
      for (const section of choice.matches) {
        if (section.meetings.some((meeting) => meetings.some((other) => overlaps(meeting, other)))) {
          if (choice.required && credits + Number(section.credits) <= target) recordConflicts(section);
          continue;
        }
        picked.push(section);
        meetings.push(...section.meetings);
        visit(index + 1, credits + Number(section.credits), plan + (choice.plan ? Number(section.credits) : 0), true);
        picked.pop();
        meetings.length -= section.meetings.length;
      }
      for (const group of choice.groups) counts[group] -= 1;
    } else if (choice.required) {
      blockedRequirements.add(choice.code);
    }
    if (!choice.required) visit(index + 1, credits, plan, false);
  }

  if (unavailable.length === 0 && requiredMinimum <= target) visit(0, 0, 0, false);
  const minimumAvailableCredits = !result.length && candidates.length
    ? Math.min(...candidates.flatMap(({ matches }) => matches.map(({ credits }) => Number(credits))))
    : null;
  return {
    schedules: rankSchedules(result),
    target,
    unavailable,
    requiredMinimum,
    minimumAvailableCredits,
    searchLimited: checked >= limit,
    timeConflicts: result.length ? [] : [...timeConflicts.values()],
    blockedRequirements: result.length ? [] : [...blockedRequirements],
  };
}
