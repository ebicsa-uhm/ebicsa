import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { listSavedSchedules } from '@/lib/db/schedules';
import { currentScheduleMonth } from '@/lib/schedule-builder';
import { getMyCompletedCourses } from '@/lib/db/completed-courses';
import ScheduleList from './schedule-list';

export default async function MySchedulesPage({ searchParams }: {
  searchParams: Promise<{ schedule?: string | string[] }>;
}) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) redirect('/auth/signin');

  const { schedule } = await searchParams;
  const initialSelectedId = typeof schedule === 'string' ? Number(schedule) : undefined;
  const data = await Promise.all([listSavedSchedules(email), getMyCompletedCourses()]).catch((error: unknown) => {
    console.error('Could not load saved schedules', error);
    return null;
  });
  const [schedules, completedCourses] = data ?? [[], []];

  return (
    <ScheduleList
      schedules={schedules}
      completedCourses={completedCourses.map(({ courseCode, grade, source }) => ({ courseCode, grade, source }))}
      currentMonth={currentScheduleMonth()}
      initialSelectedId={initialSelectedId}
      loadError={data ? undefined : 'Could not load your saved schedules. Try refreshing the page.'}
    />
  );
}