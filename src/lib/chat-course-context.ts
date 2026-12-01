// turns course rows from the database into text that we can give Gemini with each question
// gemini is told to use ONLY this text for course facts, so its answers come from our DB, not its memory.
import type { CourseMention, CourseWithSections } from '@/lib/db/courses'; // CourseMention = { code, guessed } from the new extractor

// the type of ONE meeting, which we can get w/ CourseWithSections: ['sections'] = the sections array, [number] = one section, etc.
type MeetingRow = CourseWithSections['sections'][number]['meetings'][number];

// turns minutes-since-midnight into a clock time, e.g. 630 -> "10:30 AM", 840 -> "2:00 PM"
const formatTime = (totalMinutes: number): string => {
  const hours24 = Math.floor(totalMinutes / 60);            // 630 / 60 = 10.5, floor rounds down to 10
  const minutes = totalMinutes % 60;                         // % = remainder: 630 % 60 = 30
  const period = hours24 >= 12 ? 'PM' : 'AM';                // 12:00 and later is PM
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;    // 14 -> 2, and both 0 and 12 become 12
  return `${hours12}:${String(minutes).padStart(2, '0')} ${period}`; // padStart turns "0" into "00" so we get 2:00, not 2:0
};

// one meeting as text, e.g. "MW 2:00 PM-3:40 PM, UHM POST 318A"
const describeMeeting = (meeting: MeetingRow): string => {
  // in the schema, null start/end times mean "Online async" (no set meeting time)
  if (meeting.startMin === null || meeting.endMin === null) return 'online, asynchronous (no set time)';
  const time = `${meeting.days} ${formatTime(meeting.startMin)}-${formatTime(meeting.endMin)}`; // e.g. "MW 2:00 PM-3:40 PM"
  // online = true if its with times = "Online sync"; otherwise it's in person. ?? = "use the right side if the left is null"
  return meeting.online ? `${time}, online (synchronous)` : `${time}, ${meeting.location ?? 'location TBA'}`;
};

// one whole course as a block of text: the course facts come first, then one line per section
const describeCourse = (course: CourseWithSections): string => {
  const lines = [                                                      // an array of lines we join with newlines at the end
    `${course.code}: ${course.title}`,                                 // "ICS 311: Algorithms"
    `  Credits: ${course.credits}`,
    `  Prerequisites: ${course.prereqText ?? 'none listed'}`,          // prereqText is optional (String?), so give a fallback
    `  Status: ${course.status}`,                                      // Core | Undergraduate | Graduate | Noncredit
  ];
  if (course.description) lines.push(`  Description: ${course.description}`); // only add optional fields when they have a value
  if (course.notes) lines.push(`  Notes: ${course.notes}`);

  if (course.sections.length === 0) {
    // most courses aren't offered every term (only 57 sections for 137 courses), so say we tell them instead of leaving a response that Gemini might fill in
    lines.push('  Sections this term: none listed');
  } else {
    for (const section of course.sections) {                           // for...of loops over each item in an array
      const meetings = section.meetings.length > 0
        ? section.meetings.map(describeMeeting).join('; ')             // several meetings, e.g. a lecture + a lab
        : 'meeting time TBA';                                          // seed skips unparsed times like "TBA", so no rows
      const closed = section.closed ? ', CLOSED' : '';                 // only mention it when the section is full
      lines.push(`  Section ${section.number} (CRN ${section.crn}${closed}): ${meetings}; instructor: ${section.instructor ?? 'TBA'}`);
    }
  }
  return lines.join('\n');                                             // '\n' = newline, so each line is on its own row
};

// the full block we send to Gemini: every course we found, plus codes the student typed that are NOT in our DB
export const buildCourseContext = (mentions: CourseMention[], courses: CourseWithSections[]): string => {
  const foundCodes = new Set(courses.map((course) => course.code)); // Set = fast "is this in here?" checks with .has()

  // only report codes the student actually TYPED with a subject. A guessed "ICS 120" from "I have 120 credits"
  // that doesn't exist is just ignored, so Gemini never says "I don't have info about ICS 120"
  const missing = mentions
    .filter((mention) => !mention.guessed && !foundCodes.has(mention.code))
    .map((mention) => mention.code);

  if (courses.length === 0 && missing.length === 0) {
    // nothing found and nothing to report: tell Gemini so it asks which course they mean instead of guessing
    return 'COURSE DATA: none. The student has not named a course we could find.';
  }

  const parts = ['COURSE DATA (from the UH course database):', ...courses.map(describeCourse)]; // ... spreads each course's text into the array
  if (missing.length > 0) {
    // naming the missing codes is what makes Gemini say "I don't have that information" instead of making something up
    parts.push(`NOT IN DATABASE (you have no information about these): ${missing.join(', ')}`);
  }
  return parts.join('\n\n'); // blank line between courses, so they're easy to tell apart
};

// one completed course, with only the 2 fields the chat needs. grade is null when the student just ticked a box (no transcript yet)
type CompletedForChat = { courseCode: string; grade: string | null };

// turns the student's completed courses into text for Gemini, e.g. "... ICS 111 (grade: A), ICS 211 (grade: not recorded)"
// safe to put in the prompt as-is: addMyCompletedCourse (Issue 29) only ever stores validated codes like 'ICS 211'
export const buildCompletedContext = (completed: CompletedForChat[]): string => {
  if (completed.length === 0) {
    // say so explicitly, otherwise Gemini might assume they've taken the usual intro courses
    return "STUDENT'S COMPLETED COURSES: none recorded yet. They can add them on their Profile page."; // double quotes because the text contains an apostrophe
  }
  const lines = completed.map((row) => `${row.courseCode} (grade: ${row.grade ?? 'not recorded'})`); // ?? = "use the right side if the left is null", so a missing grade becomes 'not recorded'
  return `STUDENT'S COMPLETED COURSES (from their profile): ${lines.join(', ')}`; // e.g. "ICS 111 (grade: A), ICS 211 (grade: not recorded)"
};