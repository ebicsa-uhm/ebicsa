'use server';

// Database code for the profile fields on User (name, major, expectedGrad): used by the profile page (Issue 27).
import { prisma } from '@/lib/prisma';                       // the shared database client
import { requireCurrentUserId } from '@/lib/db/current-user'; // who's signed in (throws if nobody)

// longest value we'll store in one field, so nobody can save a 1 MB "name" by calling the action directly
const MAX_FIELD_LENGTH = 100;

// the three profile fields. Each is string | null: null = "not filled in yet" (they're String? in schema.prisma)
type Profile = { name: string | null; major: string | null; expectedGrad: string | null };

// the signed-in user's profile, to fill the form when the page loads
export async function getMyProfile(): Promise<Profile> {
  const userId = await requireCurrentUserId();       // ALWAYS from the session, never a parameter
  const user = await prisma.user.findUnique({
    where: { id: userId },                           // id is the @id, so findUnique works
    select: { name: true, major: true, expectedGrad: true }, // select ONLY these 3 columns: never send the password hash or role to the browser
  });
  // findUnique's type says "could be null". It won't be (requireCurrentUserId just found this user),
  // but ?? gives TypeScript (and us) a safe fallback: an empty profile
  return user ?? { name: null, major: null, expectedGrad: null };
}

// tidies one form value before saving: trims spaces, caps the length, and turns an empty box into null ("not set").
// The parameter is `unknown`, not `string`: TypeScript types disappear when the code runs, so a direct call
// could send a number or an object here. unknown forces us to check before using it
const cleanField = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;              // not text at all, so treat it as "not set"
  const trimmed = value.trim().slice(0, MAX_FIELD_LENGTH); // "  Spring 2028 " -> "Spring 2028", and cut anything past 100 chars
  return trimmed === '' ? null : trimmed;                  // a cleared box saves null, not an empty string
};

// saves the form. we then send all three fields every time (even ones that didn't change)
export async function updateMyProfile(data: { name: string; major: string; expectedGrad: string }): Promise<void> {
  const userId = await requireCurrentUserId();
  await prisma.user.update({
    where: { id: userId },                                 // only the signed-in user's row
    data: {
      // we BUILD this object field by field instead of passing `data` straight through. If someone sends
      // { name: 'x', role: 'ADMIN' }, the role is simply ignored, because only these 3 columns can ever change
      name: cleanField(data.name),
      major: cleanField(data.major),
      expectedGrad: cleanField(data.expectedGrad),
    },
  });
}