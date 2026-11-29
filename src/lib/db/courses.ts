// The idea is that if a student asks, "Can I take ICS 311 after ics212?" We pull the codes out of that sentence 
// (ICS 311, ICS 212), load only those courses and their sections and meetings, and later hand just those to Gemini. 
// We don't send all 200+ courses with every message. That would be slower and cost more, and Gemini would be more 
// likely to mix courses up.



// All database reads for courses will be here (team rule: DB code goes in src/lib/db/<feature>.ts).
// Used by /api/chat now; other features (course browser, schedule builder) can reuse these functions later.
import { prisma } from '@/lib/prisma'; // the one shared Prisma client; '@/' is a shortcut for 'src/' (set in tsconfig.json)

// most course codes we'll look up for one question, so a pasted list of 50 codes can't make a giant DB query / Gemini prompt
const MAX_COURSES_PER_QUESTION = 5;

// a "regular expression" (pattern for matching text). Reads as:
//   \b             = start of a word (so "basics 101" doesn't match "ICS 101" from the middle of "basics")
//   ([A-Za-z]{2,4}) = GROUP 1: 2 to 4 letters, the subject (ICS, MATH, EE)
//   \s?-?          = an optional space, then an optional dash ("ICS 311", "ICS311", "ICS-311")
//   (\d{3}[A-Za-z]?) = GROUP 2: exactly 3 digits plus an optional letter, the number (311, 110P)
//   \b             = end of a word (so "ICS 3110" doesn't match)
//   g              = "global": find EVERY match in the text, not just the first one
const COURSE_CODE_PATTERN = /\b([A-Za-z]{2,4})\s?-?(\d{3}[A-Za-z]?)\b/g;

// pulls course codes out of a sentence, e.g. "can i take ics311 after ICS 212?" -> ['ICS 311', 'ICS 212']
export const extractCourseCodes = (text: string): string[] => {
  // matchAll gives every match; [...x] turns that into a normal array we can .map over
  const codes = [...text.matchAll(COURSE_CODE_PATTERN)].map(
    // each match is an array: [fullMatch, group1, group2]. The leading comma SKIPS item 0 (the full match) and names the other two
    ([, subject, number]) => `${subject.toUpperCase()} ${number.toUpperCase()}`, // rebuild it in the DB's format: uppercase + one space ("ICS 311")
  );
  // a Set can't hold duplicates, so new Set(...) takes away repeats; [...set] turns it back into an array. slice caps out the count of courses
  return [...new Set(codes)].slice(0, MAX_COURSES_PER_QUESTION);
};

// loads the given courses with their sections and each section's meeting times, in ONE database query
export const getCoursesByCodes = async (codes: string[]) => {
  if (codes.length === 0) return []; // nothing to look up, so skip the database query entirely

  return prisma.course.findMany({
    where: { code: { in: codes } },                     // SQL: WHERE code IN ('ICS 311', 'ICS 212')
    include: { sections: { include: { meetings: true } } }, // also grab Section rows, and each section's Meeting rows (nested include)
    orderBy: { code: 'asc' },                           // a stable order, so replies don't shuffle the cards around
  });
};

// the TYPE of one course returned above (course + sections + meetings), so other files can use it without retyping it.
// ReturnType<typeof fn> = what fn returns (a Promise of an array), Awaited<...> unwraps the Promise, [number] = "one item of that array"
export type CourseWithSections = Awaited<ReturnType<typeof getCoursesByCodes>>[number];