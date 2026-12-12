'use server';

import { hash } from 'bcrypt';
import { prisma } from './prisma';
import { isUhEmail } from './validation';

/**
 * Creates a new user in the database.
 * @param credentials, an object with the following properties: email, password.
 * @returns { ok, message }, where message explains a failure.
 */
export async function createUser(credentials: { email: string; password: string }) {
  const email = credentials.email.trim().toLowerCase();
  if (!isUhEmail(email)) {
    return { ok: false, message: 'Please use your @hawaii.edu email.' };
  }

  const taken = { ok: false, message: 'This email is already in use.' };
  // Also catches older accounts that were saved with capital letters.
  const existing = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
  });
  if (existing) return taken;

  const password = await hash(credentials.password, 10);
  try {
    await prisma.user.create({ data: { email, password } });
  } catch (error) {
    // P2002: another request created this email first.
    if ((error as { code?: string }).code === 'P2002') return taken;
    throw error;
  }
  return { ok: true, message: '' };
}

/**
 * Changes the password of an existing user in the database.
 * @param credentials, an object with the following properties: email, password.
 */
export async function changePassword(credentials: { email: string; password: string }) {
  const password = await hash(credentials.password, 10);
  await prisma.user.update({
    where: { email: credentials.email },
    data: {
      password,
    },
  });
}