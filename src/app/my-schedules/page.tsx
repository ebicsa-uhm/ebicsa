import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { listSavedSchedules } from '@/lib/db/schedules';
import ScheduleList from './schedule-list';

export default async function MySchedulesPage({ searchParams }: {
  searchParams: Promise<{ schedule?: string | string[] }>;
}) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) redirect('/auth/signin');

  const { schedule } = await searchParams;
  const initialSelectedId = typeof schedule === 'string' ? Number(schedule) : undefined;
  const schedules = await listSavedSchedules(email).catch((error: unknown) => {
    console.error('Could not load saved schedules', error);
    return null;
  });

  return (
    <ScheduleList
      schedules={schedules ?? []}
      initialSelectedId={initialSelectedId}
      loadError={schedules ? undefined : 'Could not load your saved schedules. Try refreshing the page.'}
    />
  );
}