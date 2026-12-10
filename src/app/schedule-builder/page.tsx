import { allCourses } from '@/data/courseCatalog';
import { getCurrentUserId } from '@/lib/db/current-user';
import { findSavedScheduleBySections } from '@/lib/db/schedules';
import { prisma } from '@/lib/prisma';
import { getScheduleCourseProgress, getScheduleRecommendations } from '@/lib/schedule-recommendations';
import { ICS_COURSE_TERM, parseSection } from '@/lib/schedule-builder';
import { planYearFromGraduation, samplePlanCourseYears } from '@/lib/schedule-plan';
import { readScheduleDraft, type ScheduleDraftParams } from './schedule-draft';
import ScheduleGenerator from './schedule-generator';

export default async function ScheduleBuilderPage({ searchParams }: { searchParams: Promise<ScheduleDraftParams> }) {
  const { validTerm, crns, token, planYear } = readScheduleDraft(await searchParams);
  const sectionsByCrn = crns.length && validTerm
    ? new Map(allCourses.filter(({ crn, closed }) => crn && !closed).map((row) => [row.crn, row]))
    : null;
  const included = new Set<string>();
  const initialSections = crns.flatMap((crn) => {
    const row = sectionsByCrn?.get(crn);
    if (!row || included.has(row.code)) return [];
    included.add(row.code);
    return [parseSection(row) ?? { ...row, crn, meetings: [] }];
  });
  const draftNotice = crns.length > initialSections.length
    ? 'Some sections could not be loaded. Review the selected sections before saving.' : undefined;
  const userId = await getCurrentUserId();
  const sectionCrns = initialSections.map(({ crn }) => crn);
  const key = JSON.stringify([validTerm, sectionCrns, token, draftNotice, planYear]);
  if (userId === null) return <ScheduleGenerator key={key} profile={null} draftYear={planYear} initialSections={initialSections} draftNotice={draftNotice} />;
  const prerequisiteDraft = validTerm && token ? { token, ownerId: userId } : undefined;
  const [student, completed, saved] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { major: true, expectedGrad: true } }),
    prisma.completedCourse.findMany({ where: { userId }, select: { courseCode: true, grade: true } }),
    sectionCrns.length > 0 ? findSavedScheduleBySections(userId, sectionCrns) : null,
  ]);

  const profile = getScheduleRecommendations(student?.major ?? null, completed);
  const progress = getScheduleCourseProgress(completed);
  const completedPlanCourses = [...samplePlanCourseYears(profile.samplePlan).keys()].filter(progress.completed);
  const graduationYear = planYearFromGraduation(student?.expectedGrad ?? null, ICS_COURSE_TERM);
  const initialYear = graduationYear ?? profile.initialYear;
  return <ScheduleGenerator key={key} profile={{ ...profile, initialYear }} graduationYear={graduationYear}
    ownerId={userId} draftYear={planYear} completedPlanCourses={completedPlanCourses}
    initialSections={initialSections} initiallySaved={Boolean(saved)} draftNotice={draftNotice}
    prerequisiteDraft={prerequisiteDraft} />;
}
