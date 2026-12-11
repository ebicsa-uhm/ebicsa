'use server';

// Database code for the profile fields on User (name, major, expectedGrad, profilePicture): used by the profile page (Issue 27).
import { revalidatePath } from 'next/cache';                 // tells Next.js to re-render a page with fresh data
import { prisma } from '@/lib/prisma';                       // the shared database client
import { requireCurrentUserId } from '@/lib/db/current-user'; // who's signed in (throws if nobody)

// longest value we'll store in one field, so nobody can save a 1 MB "name" by calling the action directly
const MAX_FIELD_LENGTH = 100;

// profile pictures are preset images in public/pfp, saved as paths like "/pfp/cat.png"
const MAX_PICTURE_PATH_LENGTH = 200;
// "/pfp/" + a plain file name (letters, numbers, _ . -) + an image extension. No subfolders, no "..", no outside links
const PFP_PATH_PATTERN = /^\/pfp\/[\w.-]+\.(png|jpe?g|webp|gif|svg)$/i;

// the four profile fields. Each is string | null: null = "not filled in yet" (they're String? in schema.prisma)
type Profile = { name: string | null; major: string | null; expectedGrad: string | null; profilePicture: string | null };

// the signed-in user's profile, to fill the form when the page loads
export async function getMyProfile(): Promise<Profile> {
  const userId = await requireCurrentUserId();       // ALWAYS from the session, never a parameter
  const user = await prisma.user.findUnique({
    where: { id: userId },                           // id is the @id, so findUnique works
    select: { name: true, major: true, expectedGrad: true, profilePicture: true }, // select ONLY these 4 columns: never send the password hash or role to the browser
  });
  // findUnique's type says "could be null". It won't be (requireCurrentUserId just found this user),
  // but ?? gives TypeScript (and us) a safe fallback: an empty profile
  return user ?? { name: null, major: null, expectedGrad: null, profilePicture: null };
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

// saves (or clears, with '') the signed-in user's profile picture. Pictures are the preset images in public/pfp,
// so the value is a path like "/pfp/cat.png". Kept separate from updateMyProfile
// so changing the picture never re-sends (and risks overwriting) the text fields
export async function updateMyProfilePicture(path: unknown): Promise<void> {
  const userId = await requireCurrentUserId();
  let picture: string | null = null;                       // empty or missing -> "no picture"
  if (typeof path === 'string' && path.trim() !== '') {
    const trimmed = path.trim();
    // only allow an image file directly inside /pfp/, so nobody can store "javascript:...", an outside link,
    // or "../" tricks by calling the action directly
    if (trimmed.length > MAX_PICTURE_PATH_LENGTH || !PFP_PATH_PATTERN.test(trimmed)) {
      throw new Error('Invalid profile picture');
    }
    picture = trimmed;
  }
  await prisma.user.update({
    where: { id: userId },                                 // only the signed-in user's row
    data: { profilePicture: picture },                     // only this one column changes
  });
  revalidatePath('/profile');                              // so a reload shows the new picture right away
}