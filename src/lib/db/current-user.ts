// answers "who is signed in right now?" for server code (server actions, API routes).
// NOT a 'use server' file: only other server code imports it; the browser never calls it directly.
import { auth } from '@/lib/auth';     // Auth.js v5 helper: reads the signed-in session from the request's cookie
import { prisma } from '@/lib/prisma'; // the shared database client

// returns the signed-in user's id, or null if nobody is signed in.
// Issue 28's /api/chat will use this one: null -> respond 401 "please sign in"
export const getCurrentUserId = async (): Promise<number | null> => { // Promise<number | null> = "later, gives a number OR null"
  const session = await auth();                // the session object, or null when signed out
  const email = session?.user?.email;          // our session stores the email, not the numeric id (see src/lib/auth.ts). ?. = stop safely if null
  if (!email) return null;                     // signed out, or a session with no email: treat as nobody

  const user = await prisma.user.findUnique({  // findUnique only works on @id or @unique fields, and email is @unique
    where: { email },                          // shorthand for { email: email } when the variable and field share a name
    select: { id: true },                      // only fetch the id column, NOT the password hash or anything else
  });
  return user?.id ?? null;                     // user is null if the account was deleted after signing in, so give null too
};

// same thing, but THROWS if nobody is signed in. Every "My" function (getMyProfile, addMyCompletedCourse...) starts with this,
// so they can never run for "nobody" and never touch anyone else's rows
export const requireCurrentUserId = async (): Promise<number> => { // note: just number, never null
  const userId = await getCurrentUserId();
  if (userId === null) throw new Error('Not signed in'); // throw = stop right here; the caller's try/catch (or Next's error page) handles it
  return userId;                                          // TypeScript knows this is a number now, since null was handled above
};