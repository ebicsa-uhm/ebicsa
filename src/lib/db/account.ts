// Database code for deleting an account (used by src/app/profile/actions.ts).
// NO 'use server' here, on purpose: these must never be callable from the browser.
// Only the deleteAccount action may import them, after it has checked the password.
import { prisma } from '@/lib/prisma';                       // the shared database client
import { requireCurrentUserId } from '@/lib/db/current-user'; // who's signed in (throws if nobody)

// the signed-in user's password hash, so the action can check the password they typed.
// Never return this to the browser
export async function getMyPasswordHash(): Promise<string | null> {
  const userId = await requireCurrentUserId();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { password: true },
  });
  return user?.password ?? null;
}

// deletes the signed-in user's saved schedules and then the user, in one transaction:
// both succeed or neither does. SavedSchedule.userId has no onDelete: Cascade, so the
// schedules must go first. ChatUsage and CompletedCourse rows are removed by their
// own onDelete: Cascade relations when the user row is deleted
export async function deleteMyAccountAndSchedules(): Promise<void> {
  const userId = await requireCurrentUserId();
  await prisma.$transaction([
    prisma.savedSchedule.deleteMany({ where: { userId } }),
    prisma.user.delete({ where: { id: userId } }),
  ]);
}