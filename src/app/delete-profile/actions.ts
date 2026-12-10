'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { compare } from 'bcrypt'; // or 'bcryptjs', whichever your sign-in uses
import { signOut } from '@/lib/auth';
import { getCurrentUserId } from '@/lib/db/current-user';
import { deleteMyAccountAndSchedules, getMyPasswordHash } from '@/lib/db/account';

export async function deleteAccount(password: string): Promise<{ error: string }> {
  // always re-check on the server; never trust the client
  const userId = await getCurrentUserId();
  if (userId === null) redirect('/auth/signin');
  if (!password) return { error: 'Please enter your password.' };

  const passwordHash = await getMyPasswordHash();
  if (!passwordHash) return { error: 'This account has no password to verify.' };

  const matches = await compare(password, passwordHash);
  if (!matches) return { error: 'Incorrect password.' };

  try {
    await deleteMyAccountAndSchedules();
  } catch (err) {
    console.error('deleteAccount failed:', err);
    return { error: 'Something went wrong deleting your account. Please try again.' };
  }

  // keep these outside the try/catch: redirect() works by throwing
  await signOut({ redirect: false });
  revalidatePath('/', 'layout'); // re-render every page (and the Navbar's layout) as signed out
  redirect('/delete-profile-success');
}