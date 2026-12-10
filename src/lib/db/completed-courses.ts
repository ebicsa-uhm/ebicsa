'use server'; 

// dsatabase code for the CompletedCourse table: used by the profile checklist (Issue 27) and the AI chat (Issue 28).
import { prisma } from '@/lib/prisma';                       // the shared database client
import { requireCurrentUserId } from '@/lib/db/current-user'; // Step 1: who's signed in (throws if nobody)
import { normalizeCourseCode } from '@/lib/course-code';      // Issue 38: moved to its own file so the transcript import uses the SAME rule
import { checkTranscriptRows, GRADE_OPTIONS } from '@/lib/transcript'; // Issue 38: re-checks preview rows before saving (never trust the browser); GRADE_OPTIONS = the grades the import accepts
import type { TranscriptRow } from '@/lib/transcript';         // `import type` = only the type, nothing is loaded at runtime

// every course the signed-in user has completed, A-Z by code.
// the profile checklist uses this to pre-tick boxes; Issue 28's chat uses it for some question like "Am I ready for ICS 311?"
export async function getMyCompletedCourses() {                  // 'use server' files use the `async function` style, like dbActions.ts
  const userId = await requireCurrentUserId();                   // ALWAYS from the session, never a parameter
  return prisma.completedCourse.findMany({
    where: { userId },                                           // only THIS user's rows
    select: { courseCode: true, grade: true, term: true, source: true }, // just what the page needs (no ids, no userId)
    orderBy: { courseCode: 'asc' },                              // A-Z, so the list makes sense in the way its ordered
  });
}

// what addMyCompletedCourse sends back. The | makes it a "union": it's EITHER the first structure OR the second.
// ok is true/false, so after checking `if (result.ok)`, TypeScript knows which other field exists
type AddResult = { ok: true; courseCode: string } | { ok: false; error: string };

// marks a course as completed for the signed-in user. Safe to call twice for the same course
export async function addMyCompletedCourse(courseCode: string): Promise<AddResult> {
  const userId = await requireCurrentUserId();
  const code = normalizeCourseCode(courseCode);
  if (!code) {
    // a typo is a normal user mistake, so RETURN a message we can show, instead of throwing
    return { ok: false, error: `"${courseCode}" doesn't look like a course code. Try something like MATH 241.` };
  }

  await prisma.completedCourse.upsert({                          // upsert = "update it if it exists, otherwise create it"
    where: { userId_courseCode: { userId, courseCode: code } },  // the @@unique([userId, courseCode]) from Issue 25; Prisma names it field1_field2
    create: { userId, courseCode: code, source: 'manual' },      // new row: ticked by hand on the profile page
    update: {},                                                  // already there: change NOTHING, so a ticked box never overwrites a future transcript row's grade/term
  });
  return { ok: true, courseCode: code };                         // send back the cleaned-up code, so we can show "MATH 241" even if they typed "math241"
}

// un-marks a course for the signed-in user. Safe to call even if it wasn't marked
export async function removeMyCompletedCourse(courseCode: string): Promise<void> {
  const userId = await requireCurrentUserId();
  const code = normalizeCourseCode(courseCode);
  if (!code) return;                                             // not a course code, so nothing could be stored under it

  // deleteMany instead of delete: delete THROWS when no row matches; deleteMany just deletes 0 rows.
  // And because userId is in the where, it can only ever delete the signed-in user's own row
  await prisma.completedCourse.deleteMany({ where: { userId, courseCode: code } });
}

// what setMyCourseGrade sends back: the grade that was saved (null = cleared), or a message we can show
type GradeResult = { ok: true; grade: string | null } | { ok: false; error: string };

// sets or clears the grade on ONE of the signed-in user's completed courses.
// It changes ONLY the grade: term and source stay as they are, because the transcript import fills term
// and Rocky's schedule code keeps the saved schedule it came from in source.
// It never creates a row: the course has to be ticked/added first.
export async function setMyCourseGrade(courseCode: string, grade: string): Promise<GradeResult> {
  const userId = await requireCurrentUserId();
  const code = normalizeCourseCode(courseCode);
  if (!code) return { ok: false, error: `"${courseCode}" doesn't look like a course code.` };

  // the grade comes from the BROWSER, so check it against the same list the import accepts.
  // saved exactly like "B+" or "C" (Rocky's prereq check compares against those); '' means "no grade"
  const cleaned = typeof grade === 'string' ? grade.trim().toUpperCase() : '';
  if (cleaned && !GRADE_OPTIONS.includes(cleaned)) {
    return { ok: false, error: `"${grade}" isn't a grade we accept.` };
  }

  // updateMany instead of update: it returns how many rows changed instead of throwing, and userId in the where
  // means it can only ever touch the signed-in user's own row
  const { count } = await prisma.completedCourse.updateMany({
    where: { userId, courseCode: code },
    data: { grade: cleaned || null },                            // ONLY the grade
  });
  if (count === 0) return { ok: false, error: `${code} isn't in your completed courses yet.` };
  return { ok: true, grade: cleaned || null };
}

// Issue 38: saves the rows from the transcript preview after the student clicks Save.
// the rows come back from the BROWSER, so we run the same checks again: anyone can call a server action with made-up data.
// (that could only ever change their OWN rows, since userId always comes from the session.)
export async function saveMyTranscriptCourses(rows: unknown): Promise<TranscriptRow[]> { // unknown: check it before trusting it
  const userId = await requireCurrentUserId();
  const { imported } = checkTranscriptRows(rows); // only valid, passing, de-duplicated rows survive; skipped ones are ignored

  // $transaction([...]) runs every upsert together: either ALL rows save, or (if one fails) NONE do
  await prisma.$transaction(
    imported.map((row) =>
      prisma.completedCourse.upsert({
        where: { userId_courseCode: { userId, courseCode: row.courseCode } }, // the @@unique([userId, courseCode]) from Issue 25
        create: { userId, courseCode: row.courseCode, grade: row.grade, term: row.term, source: 'transcript' },
        update: { grade: row.grade, term: row.term, source: 'transcript' }, // a transcript row REPLACES a manual tick (adds the grade + term)
      }),
    ),
  );
  return imported; // what was actually saved, so the page can show grades without reloading
}

// the ICS courses for the profile checklist, A-Z. Course info is public (the course browser shows it too), so no sign-in check
export async function getIcsCoursesForChecklist() {
  return prisma.course.findMany({
    where: { subject: 'ICS', status: { in: ['Core', 'Undergraduate'] } }, // undergrad only: the checklist is grouped 100-400, so skip Graduate/Noncredit
    select: { code: true, title: true },                         // just what a checkbox label needs
    orderBy: { code: 'asc' },                                    // "ICS 101", "ICS 110P", "ICS 111"... already in level order
  });
}

// the non-ICS courses that ICS prerequisites mention (found by scanning Course.prereqText in our DB)
// These become a second group of checkboxes, so students never have to type a course code
// Not exported: a 'use server' file can only export async functions, so the page gets it through the function below
const OTHER_PREREQ_COURSES = [
  'MATH 203', 'MATH 215', 'MATH 241', 'MATH 251A', 'MATH 301', 'MATH 307', 'MATH 311', 'MATH 372', // calculus / math track
  'ECE 160', 'ECE 205', 'ECE 362', 'ECE 367', 'ECE 369',                                          // ECE alternatives to some ICS prereqs
  'PHYS 151', 'PHYS 170',                                                                        // physics (ICS 462)
  'CINE 215',                                                                                    // cinematic arts (ICS 484-486)
];

// the second checkbox group on the profile page ("Math & other prerequisites").
// Same { code } structure as the ICS list; no titles, because these courses aren't in our Course table
export async function getOtherPrereqCoursesForChecklist() {
  return OTHER_PREREQ_COURSES.map((code) => ({ code })); // ({ code }) = return an object; the extra () stop JS reading { as a function body
}