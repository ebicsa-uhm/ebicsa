'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { createSavedSchedule, ScheduleError, updateSavedSchedule } from '@/lib/db/schedules';
import type { ScheduleChange } from '@/lib/db/schedules';

export async function saveSchedule(
  name: string,
  term: string,
  crns: string[],
): Promise<{ id: number } | { error: string }> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return { error: 'Sign in to save schedules to your account.' };

  try {
    const { id } = await createSavedSchedule(email, { name, term, crns });
    revalidatePath('/my-schedules');
    return { id };
  } catch (error) {
    if (error instanceof ScheduleError) return { error: error.message };
    console.error('Could not save schedule', error);
    return { error: 'Could not save this schedule. Try again.' };
  }
}

export async function changeSchedule(
  id: number,
  change: ScheduleChange,
): Promise<{ error?: string }> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return { error: 'Sign in again to update your schedules.' };

  try {
    await updateSavedSchedule(email, id, change);
    revalidatePath('/my-schedules');
    return {};
  } catch (error) {
    if (error instanceof ScheduleError) return { error: error.message };
    console.error('Could not update schedule', error);
    return { error: 'Could not update your saved schedules. Try again.' };
  }
}