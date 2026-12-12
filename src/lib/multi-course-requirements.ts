import { allCourses } from '../data/courseCatalog';
import type { IcsCourse } from '../data/icsCourses';
import { sectionGenEdTags } from './schedule-gen-ed';
import { getScheduleCourseProgress } from './schedule-recommendations';

export type RequirementProgress = {
  key: 'WI' | 'FG';
  label: string;
  /** Number of courses (WI) or distinct groups (FG) the degree needs. */
  needed: number;
  /** Completed courses that count, with the designation that counted them. */
  counted: { code: string; tag: string }[];
  /** Completed courses whose designations we can't see (not in this term's catalog data). */
  unknown: string[];
};

const FG_GROUPS = ['FGA', 'FGB', 'FGC'];

// Designations are Banner section attributes from the current term's catalog, because a completed course's
// designation isn't stored in My Profile (and the transcript import doesn't read it). A course the catalog
// has no attribute data for is "unknown" rather than assumed to have none.
export function multiCourseRequirementProgress(
  completions: { courseCode: string; grade: string | null }[],
  catalog: IcsCourse[] = allCourses,
): RequirementProgress[] {
  const progress = getScheduleCourseProgress(completions);
  const tags = new Map<string, Set<string>>();
  for (const row of catalog) {
    if (!row.attrCodes) continue;
    const known = tags.get(row.code) ?? new Set<string>();
    for (const tag of sectionGenEdTags(row.attrCodes)) known.add(tag);
    tags.set(row.code, known);
  }
  const done = [...progress.grades.keys()].filter((code) => progress.completed(code)).sort();
  const unknown = done.filter((code) => !tags.has(code));
  const withTag = (wanted: string[]) => done.flatMap((code) => {
    const tag = wanted.find((candidate) => tags.get(code)?.has(candidate));
    return tag ? [{ code, tag }] : [];
  });
  const fg: RequirementProgress['counted'] = [];
  for (const entry of withTag(FG_GROUPS)) if (!fg.some(({ tag }) => tag === entry.tag)) fg.push(entry);
  return [
    { key: 'WI', label: 'Writing Intensive (WI)', needed: 5, counted: withTag(['WI']), unknown },
    { key: 'FG', label: 'Global & Multicultural (FG)', needed: 2, counted: fg, unknown },
  ];
}

/** Designation (WI, FGA, HSL, DS...) -> completed courses that carry it, from the current term's catalog attributes. */
export function completedDesignations(
  completions: { courseCode: string; grade: string | null }[],
  catalog: IcsCourse[] = allCourses,
) {
  const progress = getScheduleCourseProgress(completions);
  const byCourse = new Map<string, Set<string>>();
  for (const row of catalog) {
    for (const tag of sectionGenEdTags(row.attrCodes)) byCourse.set(row.code, (byCourse.get(row.code) ?? new Set()).add(tag));
  }
  const result: Record<string, string[]> = {};
  for (const code of [...progress.grades.keys()].filter((item) => progress.completed(item)).sort()) {
    for (const tag of byCourse.get(code) ?? []) (result[tag] ??= []).push(code);
  }
  return result;
}
