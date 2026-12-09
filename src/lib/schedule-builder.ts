import { courseParticipation, courseStatus, icsCourses as legacyCourses } from '../data/icsCourses';
import { catalogTerm, icsCourses } from '../data/generated-ics-courses';
import type { CourseStatus, IcsCourse } from '../data/icsCourses';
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
const resultLimit = 50;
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

export function coursePreferenceOptions(code: string, term: string) {
  const listed = (sectionsByTerm.get(term) ?? []).filter((section) => section.code === code);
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

export type CoursePreferences = {
  days?: string[];
  format?: string;
  start?: number;
  end?: number;
};

export function generateSchedules(
  courses: string[],
  preferences: {
    term: string;
    days: string[];
    start: number;
    end: number;
    format: string;
    byCourse?: Record<string, CoursePreferences | undefined>;
  },
) {
  const schedules: Section[][] = [];
  const unavailableCourses: { code: string; reason: string }[] = [];
const termSections = sectionsByTerm.get(preferences.term) ?? [];

const choices = courses.map((code) => {
  function unavailable(reason: string): Section[] {
    unavailableCourses.push({ code, reason });
    return [];
  }

  const listed = termSections.filter((section) => section.code === code);
  const offered = openSections(listed);

  if (offered.length === 0) {
    if (listed.some((section) => section.closed)) {
      return unavailable(
        `EBICSA lists this course as not offered in ${preferences.term}. Try another term or choose a different course.`,
      );
    }

    return unavailable(
      `No sections are listed for ${preferences.term} in EBICSA. Try another term or choose a different course.`,
    );
  }

    const override = preferences.byCourse?.[code];
    const days = override?.days ?? preferences.days;
    const format = override?.format ?? preferences.format;
    const start = override?.start ?? preferences.start;
    const end = override?.end ?? preferences.end;

    if (start >= end) {
      return unavailable(
        'This course’s start time must be before its end time. Check its preferences and the builder’s time window.',
      );
    }

    const matchingFormat = offered.filter((section) => (
      !format || courseParticipation(section) === format
    ));

  if (matchingFormat.length === 0) {
    const formats = [...new Set(offered.map(courseParticipation))].join(', ');
    return unavailable(`The listed sections are offered in these formats: ${formats}. Try Any format.`);
  }

  const scheduled = matchingFormat.map(parseSection).filter((section) => section !== null);

  if (scheduled.length === 0) {
    return unavailable(
      'The sections for your selected format lack usable meeting details. Check the course listing or try another format.',
    );
  }

  const matchingDays = scheduled.filter((section) => section.meetings.every((meeting) => (
    meeting.days.every((day) => days.includes(day))
  )));

  if (matchingDays.length === 0) {
    return unavailable(
      'Sections with meeting details in your selected format meet on days outside your availability. Try adding more days.',
    );
  }

  const eligible = matchingDays.filter((section) => section.meetings.every((meeting) => (
    meeting.start >= start && meeting.end <= end
  )));

  if (eligible.length === 0) {
    return unavailable(
      'Sections that match your format and days meet outside your time window. Try an earlier start or later end.',
    );
  }

  return eligible;
});

  function visit(index: number, chosen: Section[], meetings: Meeting[]) {
    if (index === choices.length) {
      schedules.push(chosen);
      return;
    }

    for (const section of choices[index]) {
      if (schedules.length > resultLimit) break;
      if (section.meetings.some((meeting) => meetings.some((other) => overlaps(meeting, other)))) continue;
      visit(index + 1, [...chosen, section], [...meetings, ...section.meetings]);
    }
  }

  if (courses.length && unavailableCourses.length === 0) visit(0, [], []);

  return {
    term: preferences.term,
    schedules: schedules.slice(0, resultLimit),
    hasMore: schedules.length > resultLimit,
    unavailableCourses,
  };
}