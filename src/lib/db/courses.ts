// The idea is that if a student asks, "Can I take ICS 311 after ics212?" We pull the codes out of that sentence 
// (ICS 311, ICS 212), load only those courses and their sections and meetings, and later hand just those to Gemini. 
// We don't send all 200+ courses with every message. That would be slower and cost more, and Gemini would be more 
// likely to mix courses up.



// All database reads for courses will be here (team rule: DB code goes in src/lib/db/<feature>.ts).
// Used by /api/chat now; other features (course browser, schedule builder) can reuse these functions later.
import { prisma } from '@/lib/prisma'; // the one shared Prisma client; '@/' is a shortcut for 'src/' (set in tsconfig.json)
import { CATALOG_TERM } from '@/data/courseCatalog';

// most course codes we'll look up for one question, so a pasted list of 50 codes can't make a giant DB query / Gemini prompt
const MAX_COURSES_PER_QUESTION = 5;

// one course the student mentioned. guessed = true when they only typed a number ("314") and WE assumed ICS
export type CourseMention = { code: string; guessed: boolean };

// subjects that appear anywhere in our course data (Course.subject, prerequisites, notes). Short list, known in advance,
// unlike a list of English words to ignore, which would never be complete. Add a subject here if the data ever gains one
const KNOWN_SUBJECTS = new Set(['ICS', 'ECE', 'MATH', 'CINE', 'DATA', 'PHYS', 'LIS']);

// two patterns joined by | ("OR"); each match fills in the groups of whichever side matched:
//   \b([A-Za-z]{2,4})\s?-?(\d{3}[A-Za-z]?)\b  = a word + number, like "ICS 311" or "take 311"  (groups 1 and 2)
//   \b(\d{3}[A-Za-z]?)\b                      = a number on its own, like "314"               (group 3)
// \d{3} plus the \b's means exactly 3 digits, so "2026" and CRNs like "52928" don't match
const COURSE_CODE_PATTERN = /\b([A-Za-z]{2,4})\s?-?(\d{3}[A-Za-z]?)\b|\b(\d{3}[A-Za-z]?)\b/g;

// turns ONE regex match into a mention, e.g. "math 241" -> { code: 'MATH 241', guessed: false }, "314" -> { code: 'ICS 314', guessed: true }
// RegExpMatchArray = the type of one match from matchAll: [whole match, group 1, group 2, group 3]
const toMention = ([, word, numberAfterWord, bareNumber]: RegExpMatchArray): CourseMention => { // the leading comma skips item 0 (the whole match)
  const number = (numberAfterWord ?? bareNumber).toUpperCase(); // only ONE side of the | matched, so one of these is undefined; ?? picks the other
  const typed = word ?? '';                       // the word exactly as typed ('' when it was a bare number)
  const subject = typed.toUpperCase();
  // a real subject = one we know ("math 241"), OR typed in ALL CAPS ("HIST 151"). typed === subject is only true when it was already uppercase
  const isSubject = KNOWN_SUBJECTS.has(subject) || (typed !== '' && typed === subject);
  if (isSubject) {
    return { code: `${subject} ${number}`, guessed: false };  // a subject was named: "MATH 241", "HIST 151"
  }
  return { code: `ICS ${number}`, guessed: true };  // bare number, or an everyday word like "take": assume ICS
};

// Issue 57: true only for a full code with a subject we KNOW, e.g. "ICS 313" or "MATH 307".
// Used for the chat's replies, where "313", "3 credits" or a room like "POST 318A" must NOT count as courses
const isKnownFullCode = (mention: CourseMention): boolean =>
  !mention.guessed && KNOWN_SUBJECTS.has(mention.code.split(' ')[0]); // split(' ')[0] = the subject part: 'MATH 307' -> 'MATH'

// finds course mentions in the student's text, then (Issue 57) full codes in the chat's latest reply.
// e.g. ("any sections?", "Try ICS 313") -> [{ code: 'ICS 313', guessed: false }]
// replyText = '' is a default value: callers that pass only one argument still work
export const extractCourseMentions = (text: string, replyText = ''): CourseMention[] => {
  const fromStudent = [...text.matchAll(COURSE_CODE_PATTERN)].map(toMention);           // everything the student typed, bare numbers included
  const fromReply = [...replyText.matchAll(COURSE_CODE_PATTERN)].map(toMention).filter(isKnownFullCode); // only "ICS 313"-style codes from the reply
  const mentions = [...fromStudent, ...fromReply];                                       // student's codes FIRST, so they win the 5-course cap below

  // a Map keyed by code keeps only the FIRST mention of each code (the text is newest-first, so the newest one is prioritized)
  const unique = new Map<string, CourseMention>();
  for (const mention of mentions) {
    if (!unique.has(mention.code)) unique.set(mention.code, mention);
  }
  return [...unique.values()].slice(0, MAX_COURSES_PER_QUESTION); // .values() = the mentions; [...] makes it an array; slice caps it
};
// loads the given courses with their sections and each section's meeting times, in ONE database query
export const getCoursesByCodes = async (codes: string[]) => {
  if (codes.length === 0) return []; // nothing to look up, so skip the database query entirely

  return prisma.course.findMany({
    where: { code: { in: codes } },                     // SQL: WHERE code IN ('ICS 311', 'ICS 212')
    // Only current-term, non-retired sections: reseeding retires sections
    // Banner no longer lists instead of deleting them (saved schedules keep
    // their references).
    include: {
      sections: {
        where: { term: CATALOG_TERM, active: true },
        include: { meetings: true },
      },
    },
    orderBy: { code: 'asc' },                           // a stable order, so replies don't shuffle the cards around
  });
};

// the TYPE of one course returned above (course + sections + meetings), so other files can use it without retyping it.
// ReturnType<typeof fn> = what fn returns (a Promise of an array), Awaited<...> unwraps the Promise, [number] = "one item of that array"
export type CourseWithSections = Awaited<ReturnType<typeof getCoursesByCodes>>[number];

// loads the code, title and prerequisites of every course in a degree pathway (Issue 37), so the chat can answer
// "what should I take next?" even when the student didn't type any course codes (COURSE DATA would be empty then)
// lighter than getCoursesByCodes: no sections/meetings, since a pathway has ~15-20 courses and their sections would bloat the prompt
// no MAX_COURSES_PER_QUESTION cap here: the codes come from our own DEGREE_PATHWAYS file, not from what the student typed
export const getPathwayCourses = async (codes: string[]) => { // async = this function waits on the database, so it returns a Promise
  if (codes.length === 0) return [];                          // nothing to look up, so skip the query (same guard as getCoursesByCodes)

  return prisma.course.findMany({
    where: { code: { in: codes } },                           // SQL: WHERE code IN ('ICS 111', 'ICS 141', ...)
    select: { code: true, title: true, credits: true, prereqText: true, status: true }, // + credits/status: everything a course card shows, so cards need no extra query
    orderBy: { code: 'asc' },                                 // A-Z, so the prompt is the same every time for the same pathway
  });
};

// the TYPE of one row returned above: { code: string; title: string; prereqText: string | null }
// same trick as CourseWithSections: Awaited unwraps the Promise, [number] = "one item of the array"
export type PathwayCourse = Awaited<ReturnType<typeof getPathwayCourses>>[number];
