import { ICS_COURSE_TERM, schedulePlanYears, type SchedulePlanYear } from '@/lib/schedule-builder';

export type ScheduleDraftParams = {
  term?: string | string[];
  crn?: string | string[];
  draft?: string | string[];
  year?: string | string[];
};

export function readScheduleDraft({ term, crn, draft, year }: ScheduleDraftParams) {
  return {
    planYear: schedulePlanYears.find((option) => String(option) === year),
    validTerm: term === ICS_COURSE_TERM,
    crns: typeof crn === 'string' ? [crn] : crn ?? [],
    token: typeof draft === 'string' && /^[0-9a-f-]{36}$/i.test(draft) ? draft : undefined,
  };
}

export function scheduleDraftHref(builder: 'generator' | 'manual', crns: string[], token?: string, year?: SchedulePlanYear) {
  const params = new URLSearchParams({ term: ICS_COURSE_TERM });
  for (const crn of crns) params.append('crn', crn);
  if (token) params.set('draft', token);
  if (year) params.set('year', String(year));
  const path = builder === 'generator' ? '/schedule-builder' : '/schedule-builder/manual';
  return `${path}?${params}`;
}
