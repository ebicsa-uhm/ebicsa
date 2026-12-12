'use server';

import { hash } from 'bcrypt';
import { prisma } from './prisma';

/**
 * Creates a new user in the database.
 * @param credentials, an object with the following properties: email, password.
 * @returns { ok, message }, where message explains a failure.
 */
export async function createUser(credentials: { email: string; password: string }) {
  if (!credentials.email.toLowerCase().endsWith('@hawaii.edu')) {
    return { ok: false, message: 'Please use your @hawaii.edu email.' };
  }

  const password = await hash(credentials.password, 10);
  try {
    await prisma.user.create({
      data: {
        email: credentials.email,
        password,
      },
    });
  } catch (error) {
    // P2002 is Prisma's unique constraint violation.
    if ((error as { code?: string }).code === 'P2002') {
      return { ok: false, message: 'This email is already in use.' };
    }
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