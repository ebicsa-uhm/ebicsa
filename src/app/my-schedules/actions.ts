'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { createSavedSchedule, DuplicateScheduleError, ScheduleError, suggestScheduleName, updateSavedSchedule } from '@/lib/db/schedules';
import type { PrerequisiteConfirmation } from '@/lib/schedule-prerequisite-confirmations';
import type { ScheduleChange } from '@/lib/db/schedules';

export async function getSuggestedScheduleName() {
  const session = await auth();
  if (!session?.user?.email) return null;
  return suggestScheduleName(session.user.email);
}

export async function saveSchedule(
  name: string,
  term: string,
  crns: string[],
  confirmations: PrerequisiteConfirmation[] = [],
): Promise<{ id: number; name: string } | { duplicateId: number; name: string; message: string; inHistory: boolean } | { error: string }> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return { error: 'Sign in to save schedules to your account.' };

  try {
    const saved = await createSavedSchedule(email, { name, term, crns, confirmations });
    if (confirmations?.length) revalidatePath('/profile');
    revalidatePath('/my-schedules');
    return saved;
  } catch (error) {
    if (error instanceof DuplicateScheduleError) {
      return { duplicateId: error.scheduleId, name: error.scheduleName, message: error.message, inHistory: error.inHistory };
    }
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
    if (change.type === 'completeCourses' || change.type === 'delete') revalidatePath('/profile');
    revalidatePath('/my-schedules');
    return {};
  } catch (error) {
    if (error instanceof ScheduleError) return { error: error.message };
    console.error('Could not update schedule', error);
    return { error: 'Could not update your saved schedules. Try again.' };
  }
}