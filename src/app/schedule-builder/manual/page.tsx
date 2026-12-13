import { allCourses } from '@/data/courseCatalog';
import { courseParticipation, courseStatus, sectionStatus } from '@/data/icsCourses';
import { getCurrentUserId } from '@/lib/db/current-user';
import { parseMeetings } from '@/lib/parse-meetings';
import { sectionGenEdTags } from '@/lib/schedule-gen-ed';
import { getScheduleCourseProgress, getScheduleRecommendations, prerequisiteCourseCodes } from '@/lib/schedule-recommendations';
import { planYearFromGraduation, samplePlanCourseYears } from '@/lib/schedule-plan';
import { ICS_COURSE_TERM } from '@/lib/schedule-builder';
import { findSavedScheduleBySections, getScheduleProfile } from '@/lib/db/schedules';
import { readScheduleDraft, type ScheduleDraftParams } from '../schedule-draft';
import { completedDesignations, multiCourseRequirementProgress } from '@/lib/multi-course-requirements';
import ManualBuilder from './manual-builder';
import type { ManualCourse, Selection } from './manual-builder';

export default async function ManualBuilderPage({ searchParams }: {
  searchParams: Promise<ScheduleDraftParams>;
}) {
  const { validTerm, crns: requested, token, planYear } = readScheduleDraft(await searchParams);
  const ownerId = await getCurrentUserId();
  const { major, expectedGrad, completed } = ownerId === null
    ? { major: null, expectedGrad: null, completed: [] } : await getScheduleProfile(ownerId);
  const plan = getScheduleRecommendations(major, completed);
  const initialYear = planYear ?? planYearFromGraduation(expectedGrad, ICS_COURSE_TERM) ?? plan.initialYear;
  const progress = getScheduleCourseProgress(completed);
  const completedPlanCourses = [...samplePlanCourseYears(plan.samplePlan).keys()].filter(progress.completed);
  const degreeCatalog = major?.startsWith('ba-') ? plan.planSource
    : 'https://catalog.manoa.hawaii.edu/preview_program.php?catoid=4&poid=1682&print';
  const degreeCourses = new Set(plan.degreeCourses);
  const recommendations = new Map(plan.recommendations.map((course) => [course.code, course]));
  const courses = new Map<string, ManualCourse>();
  const sections = new Map<string, Selection>();
  for (const row of allCourses) {
    const recommendation = recommendations.get(row.code);
    const course = courses.get(row.code) ?? {
      code: row.code,
      title: row.title,
      status: courseStatus(row.code),
      degreeCourse: degreeCourses.has(row.code),
      requirement: recommendation?.category === 'Requirements',
      completed: progress.completed(row.code),
      recommendedYears: recommendation && !recommendation.browseOnly && recommendation.category !== 'Gen Eds'
        ? recommendation.years : [],
      genEdTags: [],
      sections: [],
    };
    const tags = sectionGenEdTags(row.attrCodes);
    course.genEdTags = [...new Set([...course.genEdTags, ...tags])];
    courses.set(row.code, course);
    if (!row.crn || row.closed) continue;
    const prerequisite = row.prerequisites?.trim();
    const section = {
      crn: row.crn,
      number: row.section ?? row.crn,
      credits: row.credits,
      format: courseParticipation(row),
      status: sectionStatus(row),
      meetings: parseMeetings(row.schedule),
      attributes: tags,
      prerequisite: prerequisite ? {
        text: prerequisite,
        verified: /^recommended:/i.test(prerequisite) || progress.verifiesPrerequisites(row.code, prerequisite),
        recorded: prerequisiteCourseCodes(row.code, prerequisite).flatMap((code) => (
          progress.grades.has(code) ? [{ code, grade: progress.grades.get(code) ?? null }] : []
        )),
      } : undefined,
    };
    course.sections.push(section);
    sections.set(row.crn, { code: row.code, section });
  }

  const sortedCourses = [...courses.values()].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const selected: Selection[] = [];
  let draftNotice = '';
  if (requested.length && !validTerm) {
    draftNotice = 'This draft uses a different term. Choose sections from the current catalog.';
  } else {
    for (const code of requested) {
      const match = sections.get(code);
      if (!match || selected.some((entry) => entry.code === match.code)) continue;
      selected.push(match);
    }
    if (selected.length < requested.length) {
      draftNotice = 'Some sections could not be loaded. Review the selected sections before saving.';
    }
  }
  const crns = selected.map(({ section }) => section.crn);
  const prerequisiteDraft = validTerm && token && ownerId !== null ? { token, ownerId } : undefined;
  const initiallySaved = ownerId !== null && crns.length > 0
    && Boolean(await findSavedScheduleBySections(ownerId, crns));
  const draftKey = JSON.stringify([crns, draftNotice, token, planYear]);
  return <ManualBuilder key={draftKey} term={ICS_COURSE_TERM} courses={sortedCourses} degreeCatalog={degreeCatalog}
    planName={plan.name} initialYear={initialYear} samplePlan={plan.samplePlan} planSource={plan.planSource}
    completedPlanCourses={completedPlanCourses} requirements={multiCourseRequirementProgress(completed)} completedDesignations={completedDesignations(completed)} initialSelection={selected} initiallySaved={initiallySaved} draftNotice={draftNotice} prerequisiteDraft={prerequisiteDraft} />;
}
