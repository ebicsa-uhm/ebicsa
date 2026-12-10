// Issue 37 review: regression tests for the chat's pathway block and course cards.
// Run with:  npx tsx --test src/lib/chat-course-context.test.ts
// Uses Node's built-in test runner (node:test), so no new packages. No database or Gemini: every row below is made up here for the sake of testing
import { test } from 'node:test';              // test('name', () => {...}) = one test case
import assert from 'node:assert/strict';       // assert.equal / assert.match / ... throw (= the test fails) when a check is false
import { buildCourseCards, buildCourseContext, buildGraduationContext, buildPathwayContext, DATA_TERM, describeGenEd, findPathway } from '@/lib/chat-course-context'; // Issue 57: + buildCourseContext and DATA_TERM for the term tests
import type { PathwayCourse } from '@/lib/db/courses';
import { extractCourseMentions } from '@/lib/db/courses'; // Issue 57: tests for the reply-code lookup (no DB query runs; this only reads text)

// a fake pathway course row (same idea as getPathwayCourses returns). prereqText null = "we don't have the prerequisite text"
const row = (code: string, prereqText: string | null): PathwayCourse => ({ code, title: `${code} title`, credits: '3', prereqText, status: 'Core' });

const BA_ROWS = [
  row('ICS 111', null),
  row('ICS 212', 'ICS 211 (C or better)'),
  row('ICS 312', 'ICS 311 or ECE 367 (C), ICS 212 or ECE 205 (C or concurrent), and ICS 314 (C)'),
  row('ICS 351', null),
];

// the Issue 37 example: B.A. ICS with ICS 111/141/211 completed (ICS 141 ticked by hand, so no grade)
const COMPLETED = [
  { courseCode: 'ICS 111', grade: 'A' },
  { courseCode: 'ICS 141', grade: null },
  { courseCode: 'ICS 211', grade: 'B+' },
];

test('BA ICS: each course shows its status from the completed rows', () => {
  const text = buildPathwayContext(findPathway('ba-ics'), BA_ROWS, COMPLETED);
  assert.match(text, /STUDENT'S DEGREE PATHWAY: B\.A\. ICS - General Track/);
  assert.match(text, /ICS 111 \[completed, grade A\]/);
  assert.match(text, /ICS 212 \[not completed\]/);
  assert.match(text, /rule: Choose two of the four options/);    // the choice rule reaches Gemini (wording updated in icsCourses.ts on Dec 9)
  assert.doesNotMatch(text, /Scope:/);                           // only BAM pathways get this line
});

test('a ticked box with no grade says the grade is not recorded', () => {
  const text = buildPathwayContext(findPathway('ba-ics'), BA_ROWS, COMPLETED);
  assert.match(text, /ICS 141 \[completed, grade not recorded\]/);
});

test('prerequisite alternatives are passed on word for word', () => {
  const text = buildPathwayContext(findPathway('ba-ics'), BA_ROWS, COMPLETED);
  assert.match(text, /ICS 312 title\. Prerequisites: ICS 311 or ECE 367 \(C\), ICS 212 or ECE 205 \(C or concurrent\), and ICS 314 \(C\)/);
});

test('missing prerequisite data never looks like "no prerequisites"', () => {
  const text = buildPathwayContext(findPathway('ba-ics'), BA_ROWS, COMPLETED);
  assert.match(text, /ICS 351 title\. Prerequisites: NOT IN OUR DATA/);   // row exists, text is null
  assert.match(text, /No prerequisite data for: .*ICS 331/);             // no row at all
  assert.doesNotMatch(text, /Prerequisites: none listed/);
});

test('BAM student with zero optional picks: Scope line and the "up to 2" group are shown', () => {
  const text = buildPathwayContext(findPathway('bs-ms-cs'), [], COMPLETED);
  assert.match(text, /Scope: this is only the BAM double-count pathway/);
  assert.match(text, /Graduate Picks \(up to 2\): ICS 613 \[not completed\]/);
});

test('no major, or a key that is not a pathway, says "not set"', () => {
  assert.match(buildPathwayContext(findPathway(null), [], COMPLETED), /STUDENT'S DEGREE PATHWAY: not set/);
  assert.match(buildPathwayContext(findPathway('old-key'), [], COMPLETED), /STUDENT'S DEGREE PATHWAY: not set/);
});

test('a pathway-only recommendation gets a card, with the completion badge', () => {
  const cards = buildCourseCards([' ics 212', 'ICS 111'], BA_ROWS, ['ICS 111']); // no mentioned courses, only pathway rows
  assert.deepEqual(cards.map((card) => [card.code, card.taken]), [['ICS 212', false], ['ICS 111', true]]);
});

test('cards drop made-up codes and duplicates, and keep at most 5', () => {
  const many = ['ICS 101', 'ICS 102', 'ICS 103', 'ICS 104', 'ICS 105', 'ICS 106'].map((code) => row(code, null));
  const cards = buildCourseCards(['ICS 999', 'ICS 101', 'ICS 101', 'ICS 102', 'ICS 103', 'ICS 104', 'ICS 105', 'ICS 106'], many, []);
  assert.deepEqual(cards.map((card) => card.code), ['ICS 101', 'ICS 102', 'ICS 103', 'ICS 104', 'ICS 105']);
});

// Issue 57: the chat must know which term its sections are for
test('DATA_TERM is a real term label like "Spring 2027"', () => {
  assert.match(DATA_TERM, /^(Spring|Fall) \d{4}$/); // ^ and $ = the WHOLE string must match, \d{4} = exactly 4 digits
});

test('COURSE DATA names the term, even when no course was found', () => {
  const text = buildCourseContext([], []);                                // [] = no mentions and no courses: the "none" case
  assert.match(text, new RegExp(`Section data term: ${DATA_TERM}\\.`));  // new RegExp(...) builds a regex from a string; \\. = a literal dot
});


// Issue 57: courses the chat named in its last reply get looked up too
test('full codes in the chat reply are looked up', () => {
  const mentions = extractCourseMentions('any sections next semester?', 'You could take ICS 313 or MATH 307 next.');
  assert.deepEqual(mentions.map((m) => m.code), ['ICS 313', 'MATH 307']); // deepEqual compares arrays item by item
});

test('bare numbers, everyday words and room names in a reply are ignored', () => {
  const mentions = extractCourseMentions('when does it meet?', 'It is 313, 3 credits, and meets in POST 318A.');
  assert.deepEqual(mentions, []); // "is 313" -> guessed, "POST 318A" -> unknown subject: both dropped
});

test("the student's own codes come first under the 5-course cap", () => {
  const mentions = extractCourseMentions('ICS 111 ICS 211 ICS 212 ICS 241 ICS 311', 'Try ICS 313.');
  assert.equal(mentions.length, 5);
  assert.ok(!mentions.some((m) => m.code === 'ICS 313')); // .some = "is ANY item like this?"; the reply's code lost the cap
});

// Issue 57: gen-ed tags reach Gemini with their full names
test('gen-ed codes become full names with the short code kept', () => {
  const text = describeGenEd('["WI","ETH"]');
  assert.match(text, /Focus: Writing Intensive \(WI\)/);  // \( \) = literal brackets in a regex
  assert.match(text, /Focus: Ethical Issues \(ETH\)/);
});

test('unknown codes, no tags and broken JSON add nothing', () => {
  assert.equal(describeGenEd('["NI"]'), '');   // not a gen-ed code we know
  assert.equal(describeGenEd(null), '');        // section has no tags
  assert.equal(describeGenEd('not json'), '');  // bad data doesn't crash
});

// Issue 57: graduation requirements, with the B.S. science rules only where they apply
test('B.S. pathway gets the gen-ed rules and the B.S. science sequence', () => {
  const text = buildGraduationContext(findPathway('bs-ms-cs'));
  assert.match(text, /5 Writing Intensive \(WI\)/);
  assert.match(text, /CHEM 161/);
});

test('B.A. pathway gets the gen-ed rules but not the B.S. science sequence', () => {
  const text = buildGraduationContext(findPathway('ba-ics'));
  assert.match(text, /202 level/);           // HSL applies to B.A. too
  assert.doesNotMatch(text, /CHEM 161/);     // chemistry does not
});

test('no major: the B.S. rules are shown but labeled B.S. only', () => {
  assert.match(buildGraduationContext(undefined), /B\.S\. degrees only/);
});