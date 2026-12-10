'use server';

import { redirect } from 'next/navigation';
import { compare } from 'bcrypt'; // or 'bcryptjs', whichever your sign-in uses
import { signOut } from '@/lib/auth';
import { getCurrentUserId } from '@/lib/db/current-user';
import { prisma } from '@/lib/prisma'; // swap for your db client

export async function deleteAccount(password: string) {
  // always re-check on the server; never trust the client
  const userId = await getCurrentUserId();
  if (userId === null) redirect('/auth/signin');
  if (!password) return { error: 'Please enter your password.' };

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { password: true },
  });

  if (!user?.password) {
    return { error: 'This account has no password to verify.' };
  }

  const matches = await compare(password, user.password);
  if (!matches) return { error: 'Incorrect password.' };

  try {
    await prisma.user.delete({ where: { id: userId } });
  } catch {
    return { error: 'Something went wrong deleting your account. Please try again.' };
  }

  // keep this outside the try/catch: redirects work by throwing
  await signOut({ redirect: false });
  return { success: true };
}