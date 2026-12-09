import { getCurrentUserId } from '@/lib/db/current-user';
import { prisma } from '@/lib/prisma';
import { getScheduleRecommendations } from '@/lib/schedule-recommendations';
import ScheduleGenerator from './schedule-generator';

export default async function ScheduleBuilderPage() {
  const userId = await getCurrentUserId();
  if (userId === null) return <ScheduleGenerator profile={null} />;

  const [student, completed] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { major: true } }),
    prisma.completedCourse.findMany({ where: { userId }, select: { courseCode: true, grade: true } }),
  ]);

  return <ScheduleGenerator profile={getScheduleRecommendations(student?.major ?? null, completed)} />;
}
