// turns course rows from the database into text that we can give Gemini with each question
// gemini is told to use ONLY this text for course facts, so its answers come from our DB, not its memory.
import type { CourseMention, CourseWithSections, PathwayCourse } from '@/lib/db/courses'; // CourseMention = { code, guessed } from the new extractor
import { DEGREE_PATHWAYS } from '@/data/icsCourses';          // Issue 37: the static list of degree pathways (same one the Profile dropdown uses)
import type { DegreePathway } from '@/data/icsCourses';       // `import type` = only the TypeScript type, nothing is loaded when the code runs
import type { Course } from '@/components/chat/types';         // the card shape the chat widget draws
import { CATALOG_TERM } from '@/data/courseCatalog'; // Issue 57: the Banner term code our sections are for, e.g. '202730' (the same code getCoursesByCodes filters by)
import { termLabel } from '@/lib/catalog-term';       // Issue 57: turns a term code into a label, '202730' -> 'Spring 2027'
import { ATTRIBUTE_LABELS } from '@/data/attributeLabels'; // Issue 57: gen-ed code -> full name, e.g. 'WI' -> 'Focus: Writing Intensive'
import { BS_REQUIREMENTS, GENERAL_REQUIREMENTS } from '@/data/graduationRequirements'; // Issue 57: campus-wide + B.S. graduation rules as text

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

// Issue 57: a section's gen-ed tags as text, e.g. '["WI","ETH"]' -> "; gen ed: Focus: Writing Intensive (WI), Focus: Ethical Issues (ETH)"
// attrCodes is JSON text in the DB (or null). Returns '' when there are no tags we know, so the section line just doesn't mention gen ed
export const describeGenEd = (attrCodes: string | null): string => {
  if (!attrCodes) return '';                       // null or '' = no tags on this section

  let codes: unknown;                              // unknown = "not checked yet", same pattern as parseGeminiReply in route.ts
  try {
    codes = JSON.parse(attrCodes);                 // '["WI","ETH"]' -> ['WI', 'ETH']. THROWS on broken text...
  } catch {
    return '';                                     // ...so a bad row just shows no tags instead of crashing the chat
  }
  if (!Array.isArray(codes)) return '';            // must be a list

  const labels = codes
    .filter((code): code is string => typeof code === 'string' && Object.hasOwn(ATTRIBUTE_LABELS, code)) // keep only codes we have a name for (drops 'NI')
    .map((code) => `${ATTRIBUTE_LABELS[code]} (${code})`);                                             // 'WI' -> 'Focus: Writing Intensive (WI)'

  return labels.length > 0 ? `; gen ed: ${labels.join(', ')}` : ''; // starts with "; " because it goes at the END of the section line
};

// one whole course as a block of text: the course facts come first, then one line per section
const describeCourse = (course: CourseWithSections): string => {
  const lines = [                                                      // an array of lines we join with newlines at the end
    `${course.code}: ${course.title}`,                                 // "ICS 311: Algorithms"
    `  Credits: ${course.credits}`,
    `  Prerequisites: ${course.prereqText ?? 'NOT IN OUR DATA (needs confirmation; do not assume there are none)'}`,          // prereqText is optional (String?), so give a fallback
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
      lines.push(`  Section ${section.number} (CRN ${section.crn}${closed}): ${meetings}; instructor: ${section.instructor ?? 'TBA'}${describeGenEd(section.attrCodes)}`); // Issue 57: + gen-ed tags, per SECTION because they can differ between sections of one course
    }
  }
  return lines.join('\n');                                             // '\n' = newline, so each line is on its own row
};

// Issue 57: the term every section in COURSE DATA belongs to, e.g. "Spring 2027".
// Built from the same code the DB query uses, so it updates by itself when the catalog moves to a new semester
export const DATA_TERM = termLabel(CATALOG_TERM);

// Issue 57: named term, so "Spring 2027" questions match our data and "Fall 2027" questions get an honest "we only have Spring 2027"
const TERM_LINE = `Section data term: ${DATA_TERM}. Every section in COURSE DATA is for this term; there is no section data for any other term.`;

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
    return `COURSE DATA: none. The student has not named a course we could find.\n${TERM_LINE}`; // \n = new line; the term still matters with no course (e.g. "do you have Fall 2027 data?")
  }

  const parts = ['COURSE DATA (from the UH course database):', TERM_LINE, ...courses.map(describeCourse)]; // Issue 57: the term line goes before the courses, so Gemini knows which term every section is for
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

// Issue 37: finds the pathway for the major key the Profile page saved (e.g. 'ba-ics'), or undefined if there's no match.
// A null major (never set) or an old/renamed key just finds nothing, and buildPathwayContext handles that case
export const findPathway = (majorKey: string | null): DegreePathway | undefined =>
  DEGREE_PATHWAYS.find((pathway) => pathway.key === majorKey); // .find returns the FIRST item where the check is true, or undefined

// Issue 37 review: a course's status, worked out in CODE from the student's rows, so Gemini never has to guess it.
// completed = a Map of courseCode -> grade (null when they only ticked the box), e.g. "completed, grade A"
const courseStatus = (code: string, completed: Map<string, string | null>): string => {
  if (!completed.has(code)) return 'not completed';          // .has = "is this key in the Map?"
  const grade = completed.get(code);                          // .get = the value stored for that key
  return grade ? `completed, grade ${grade}` : 'completed, grade not recorded';
};

// one requirement group as a line, with each course's status, e.g.
// "- Core Courses: ICS 111 [completed, grade A], ICS 212 [not completed], ... (rule: ...)"
// The rule (hint) is what tells Gemini a group is a CHOICE, not "take all of these"
const describeRequirement = (
  group: NonNullable<DegreePathway['requirements']>[number], // NonNullable removes the `undefined` from the optional field, [number] = one group
  completed: Map<string, string | null>,                     // NEW: needed to label each course
): string => {
  if (group.text) return `- ${group.title}: ${group.text}`;  // free-text groups (e.g. MATH courses outside the ICS catalog) have no course list
  const courses = group.courses
    ?.map((code) => `${code} [${courseStatus(code, completed)}]`) // "ICS 111 [completed, grade A]"
    .join(', ') ?? 'none listed';                                  // ?. = skip if the group has no course list
  const rule = group.hint ? ` (rule: ${group.hint})` : '';         // only add the rule when the group has one
  return `- ${group.title}: ${courses}${rule}`;
};

// one pathway course with its prerequisites, e.g. "ICS 311: Algorithms. Prerequisites: ICS 211 and ICS 241, ..."
const describePathwayCourse = (course: PathwayCourse): string =>
  `${course.code}: ${course.title}. Prerequisites: ${course.prereqText ?? 'NOT IN OUR DATA (needs confirmation; do not assume there are none)'}`; // prereqText is String? in the schema, so it can be null

// the STUDENT'S DEGREE PATHWAY block for Gemini: the pathway's requirement groups + every pathway course's prerequisites.
// The prerequisites are here because "what should I take next?" names no courses, so COURSE DATA would be empty
export const buildPathwayContext = (
  pathway: DegreePathway | undefined,
  courses: PathwayCourse[],
  completed: CompletedForChat[],        // NEW: the student's completed rows (same type buildCompletedContext uses)
): string => {
  if (!pathway) {
    // no major saved, or the saved key isn't a pathway anymore: say so plainly so Gemini sends them to the Profile page instead of guessing a degree
    return "STUDENT'S DEGREE PATHWAY: not set. The student has not chosen a major on their Profile page, so you do not know their degree requirements.";
  }

  const lines = [`STUDENT'S DEGREE PATHWAY: ${pathway.label}`];          // e.g. "B.A. ICS - General Track"
  if (pathway.description) lines.push(pathway.description);              // explains BAM "double-count" pathways, which are NOT the whole B.S.
  if (pathway.note) lines.push(`Note: ${pathway.note}`);                  // no pathway has a note today, but the field exists, so pass it on if one is added

  // the 3 BAM keys start with 'bs-ms' and only list the double-count courses, not the whole B.S. degree
  if (pathway.key.startsWith('bs-ms')) {
    lines.push('Scope: this is only the BAM double-count pathway, not the full B.S. degree. Describe results as progress through this tracked pathway.');
  }
  // courseCode -> grade, so courseStatus can look each course up quickly. new Map([[key, value], ...]) builds it from pairs
  const completedMap = new Map(completed.map((row) => [row.courseCode, row.grade] as const)); // as const = "exactly a [key, value] pair"

  // the grouped requirements (core / choose-one / electives) are much clearer than the flat course list, so prefer them
  if (pathway.requirements && pathway.requirements.length > 0) {
    lines.push('Requirements (status from STUDENT\'S COMPLETED COURSES):', ...pathway.requirements.map((group) => describeRequirement(group, completedMap)));
  } else {
    lines.push(`Courses: ${pathway.courses.join(', ')}`);                 // fallback for a pathway without groups
  }

  // Issue 57: general education, language and credit rules now live in GRADUATION REQUIREMENTS, so point there instead of saying "not covered"
  lines.push('This pathway list covers only the major courses. Campus-wide and college requirements (credits, GPA, general education, language) are in GRADUATION REQUIREMENTS.');

  lines.push('Pathway course prerequisites (from the UH course database):', ...courses.map(describePathwayCourse));
  const found = new Set(courses.map((course) => course.code));            // Set = fast "is this in here?" checks
  const missing = pathway.courses.filter((code) => !found.has(code));      // pathway codes our Course table doesn't have
  if (missing.length > 0) lines.push(`No prerequisite data for: ${missing.join(', ')}`); // so Gemini doesn't make prerequisites up for them

  return lines.join('\n');
};

// Issue 57: the GRADUATION REQUIREMENTS block for Gemini: the campus-wide rules, plus the B.S. science/math rules when they apply.
// no pathway = we don't know if they're B.A. or B.S., so show the B.S. rules but label them "B.S. degrees only"
export const buildGraduationContext = (pathway: DegreePathway | undefined): string => {
  const lines = [
    'GRADUATION REQUIREMENTS (UH Mānoa, on top of the major courses; you cannot see which ones the student has met):',
    ...GENERAL_REQUIREMENTS.map((rule) => `- ${rule}`),   // ... spreads the rules into this array, each starting with "- "
  ];
  const bsRules = BS_REQUIREMENTS.map((rule) => `- ${rule}`);

  if (!pathway) {
    lines.push('B.S. degrees only (the student has not set a major, so you do not know if these apply):', ...bsRules);
  } else if (pathway.key.startsWith('bs')) {             // our B.S. keys all start with 'bs' ('bs-ms-cs', 'bs-ms-cs-ds', 'bs-ms-cs-sec')
    lines.push("B.S. requirements (this student's pathway is a B.S.):", ...bsRules);
  } else {
    // saying it out loud stops Gemini from guessing a B.A. student needs chemistry
    lines.push("This student's pathway is a B.A., so the B.S. chemistry and physics requirements do not apply.");
  }
  return lines.join('\n');
};

const MAX_CARDS = 5; // same limit as courseCodes' maxItems in REPLY_SCHEMA; we re-check here because we never fully trust Gemini's output

// the 5 card facts we copy from a DB row. Omit<Type, 'x'> = that type WITHOUT field x (taken is added below, from the student's rows)
type CardSource = Omit<Course, 'taken'>;

// Issue 37 review: builds the course cards for one reply. Gemini only picks WHICH codes; every fact on a card comes from our DB rows.
// sources = the mentioned courses AND the pathway courses, so a pathway recommendation gets a card even when the student named no course
export const buildCourseCards = (wantedCodes: string[], sources: CardSource[], completedCodes: string[]): Course[] => {
  const byCode = new Map<string, CardSource>();                           // code -> DB row, for fast lookups
  for (const course of sources) {
    if (!byCode.has(course.code)) byCode.set(course.code, course);         // a code in both lists is the same course, so keep the first
  }
  const taken = new Set(completedCodes);                                   // fast "has the student completed this?" checks

  const cleaned = wantedCodes.map((code) => code.trim().toUpperCase());   // ' ics 212' -> 'ICS 212'
  return [...new Set(cleaned)]                                             // new Set drops duplicate codes; [...] turns it back into an array (Gemini's order is kept)
    .map((code) => byCode.get(code))                                       // the DB row, or undefined if we don't have one
    .filter((course): course is CardSource => course !== undefined)        // a "type guard": drop codes with no DB row, so Gemini can never invent a card
    .slice(0, MAX_CARDS)
    .map((course) => ({                                                    // copy ONLY the card fields, so sections/ids never reach the browser
      code: course.code,
      title: course.title,
      credits: course.credits,
      prereqText: course.prereqText,
      status: course.status,
      taken: taken.has(course.code),                                       // from the student's rows, never from Gemini
    }));
};

