import { allCourses } from '../data/courseCatalog';
import { courseStatus, DEGREE_PATHWAYS, RELATED_COURSE_TITLES, type IcsCourse } from '../data/icsCourses';
import { parseSection, planYears, type PlanYear, type SchedulePlanYear } from './schedule-builder';
import { sectionGenEdTags } from './schedule-gen-ed';
import { getSamplePlan, samplePlanCourseYears } from './schedule-plan';

type Completion = { courseCode: string; grade: string | null };
type Requirement = { code: string; minimum?: string };
type Rule = Requirement[][][]; // All groups, any option per group, all courses in that option.
export type Recommendation = {
  code: string;
  title: string;
  reason: string;
  sections: IcsCourse[];
  limits: string[];
  years: SchedulePlanYear[];
  category: 'ICS' | 'Requirements' | 'Gen Eds';
  available?: boolean;
  prerequisites?: string[];
  genEdTags?: string[];
  core?: boolean;
  browseOnly?: boolean;
  completed?: boolean;
  retakeSections?: IcsCourse[];
  sectionsToReview?: IcsCourse[];
  prerequisiteCourses?: { code: string; recorded: boolean; grade: string | null }[];
  prerequisiteCodesByCrn?: Record<string, string[]>;
};

const grades = ['D-', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+'];
const normalize = (code: string) => code.trim().toUpperCase().replace(/^([A-Z]{2,5})[ -]*(\d)/, '$1 $2');
const alternatives = (codes: string[], minimum?: string): Requirement[][] => (
  codes.map((code) => [{ code, minimum }])
);

function prerequisiteRule(code: string, text: string): Rule | null {
  if (code === 'ICS 111' && text === 'Recommended: computer experience') return [];
  if (code === 'ICS 311' && text === 'ICS 211 (C or better); see department for additional prerequisites') {
    // UH Mānoa ICS 311 course information, Fall 2026. Banner omits the math pathways.
    // https://courses.ics.hawaii.edu/ics311_f26/syllabus/course-info.html
    return [alternatives(['ICS 211'], 'C'), [
      ...['ICS 241', 'ECE 362'].flatMap((discrete) => ['MATH 216', 'MATH 242', 'MATH 252A'].map((calculus) => (
        [{ code: discrete }, { code: calculus }]
      ))),
      [{ code: 'MATH 301' }, { code: 'MATH 372' }],
    ]];
  }
  if (code === 'MATH 242' && text === 'MATH 241 or MATH 251A or a grade of B or better in MATH 215; or consent') {
    return [[...alternatives(['MATH 241', 'MATH 251A']), [{ code: 'MATH 215', minimum: 'B' }]]];
  }

  // Chemistry's published wording permits placement or consent as alternatives.
  // The Generator can verify the completed-course route.
  if (code === 'CHEM 161' && text === 'C (not C-) in CHEM 131 or C (not C-) in CHEM 151 or successful completion of placement exam, or consent') {
    return [alternatives(['CHEM 131', 'CHEM 151'], 'C')];
  }
  if (code === 'CHEM 162' && text === 'C (not C-) or better in CHEM 161') {
    return [alternatives(['CHEM 161'], 'C')];
  }
  if (code === 'CHEM 162L' && text === 'C (not C-) or better in CHEM 161L and CHEM 162 (or concurrent)') {
    return [alternatives(['CHEM 161L'], 'C'), alternatives(['CHEM 162'])];
  }

  if (code === 'PHYS 151' && text === 'MATH 140X, or PHYS 215 or higher; or qualifying score on math placement exam') {
    // The Registrar spells out the math course and grade route for this section.
    // https://manoa.hawaii.edu/registrar/registration/placement-exams/
    return [alternatives(['MATH 140', 'MATH 140X', 'MATH 215', 'MATH 241', 'MATH 251A'], 'C')];
  }

  // Recognize complete course-code clauses. Anything with ambiguous prose, an unknown
  // requirement, or a mandatory consent/placement condition needs manual review.
  const groups = text.replace(/\s+\(or concurrent\)/gi, '')
    .replace(/[,;]?\s+or (?:consent|placement exam)$/i, '')
    .split(/(?<=\)),\s+(?:and\s+)?|(?<=\))\s+and\s+/i);
  const rule: Rule = [];
  for (const group of groups) {
    const grade = /\s+\(([A-D][+-]?)(?: or better| or concurrent)?\)$/i.exec(group);
    const list = grade ? group.slice(0, grade.index) : group;
    if (list.includes(',') && !/\bor\b/i.test(list)) return null;
    const options = list.split(/,\s*(?:or\s+)?|\s+or\s+/i);
    const requirements: Requirement[][] = [];
    let subject = '';
    for (const option of options) {
      const courses: Requirement[] = [];
      for (const item of option.split(/\s+&\s+/)) {
        const match = /^(?:([A-Z]{2,5}) )?(\d{3}[A-Z]?)$/.exec(item.trim());
        if (!match) return null;
        subject = match[1] ?? subject;
        if (!subject) return null;
        courses.push({ code: `${subject} ${match[2]}`, minimum: grade?.[1].toUpperCase() });
      }
      requirements.push(courses);
    }
    rule.push(requirements);
  }
  return rule;
}

export function prerequisiteCourseCodes(code: string, text: string) {
  const rule = prerequisiteRule(code, text);
  return [...new Set(rule?.flat(2).map((entry) => entry.code) ?? [])];
}

export function confirmedPrerequisiteCodes(crns: string[], confirmations: unknown, catalog = allCourses) {
  if (!Array.isArray(confirmations)) return null;
  if (!confirmations.length) return [];

  const scheduled = new Map(catalog.filter((row) => row.crn && crns.includes(row.crn)).map((row) => [row.crn, row]));
  const scheduledCodes = new Set([...scheduled.values()].map(({ code }) => code));
  const confirmed = new Set<string>();
  for (const entry of confirmations) {
    if (!entry || typeof entry.crn !== 'string' || !Array.isArray(entry.codes) || !entry.codes.length) return null;
    const section = scheduled.get(entry.crn);
    if (!section) return null;
    const allowed = prerequisiteCourseCodes(section.code, section.prerequisites?.trim() ?? '');
    for (const code of entry.codes) {
      if (typeof code !== 'string' || !allowed.includes(code) || scheduledCodes.has(code)) return null;
      confirmed.add(code);
    }
  }
  return [...confirmed];
}

function hasCredit(grade: string | null | undefined) {
  return grade === null || (grade !== undefined && (grades.includes(grade) || ['P', 'CR', 'S', 'TR'].includes(grade)));
}

function qualifies(code: string, text: string, completed: Map<string, string | null>, confirmed?: Set<string>) {
  const rule = prerequisiteRule(code, text);
  return rule !== null && rule.every((group) => group.some((option) => option.every(({ code: required, minimum }) => {
    if (confirmed?.has(required)) return true;
    const grade = completed.get(required);
    return minimum ? grade === null || grades.indexOf(grade ?? '') >= grades.indexOf(minimum) : hasCredit(grade);
  })));
}

export function coversReviewedPrerequisites(course: Recommendation, claimedCodes: string[]) {
  const reviewed = course.sectionsToReview ?? [];
  const completed = new Map(course.prerequisiteCourses?.filter(({ recorded }) => recorded)
    .map(({ code, grade }) => [code, grade]));
  const confirmed = new Set(claimedCodes);
  return reviewed.length > 0 && reviewed.every((section) => qualifies(course.code, section.prerequisites ?? '', completed, confirmed));
}

const isLab = (code: string) => /\d{3}[A-Z]?L$/.test(code);
const globalTags = ['FGA', 'FGB', 'FGC'];
// Gen Eds the sample plans list beside the major courses; the Generator fits them around those.
const fillerTags = ['HSL', 'DS', 'DB', 'WI', 'DA', 'DH', 'DL'];
// These introductory courses have published open enrollment even when a
// catalog row has no description attached.
const knownIntroGlobal = new Set(['ANTH 151', 'OCN 105', 'ANTH 152', 'GEO 102', 'POLS 150', 'GEO 151', 'REL 150']);
const enrollmentRestriction = /\b(?:restricted to|reserved for|honors program only|majors only|permission required|consent required)\b/i;

const calcI = ['MATH 215', 'MATH 241', 'MATH 251A'];
const calcII = ['MATH 216', 'MATH 242', 'MATH 252A'];
const generalCore = ['ICS 111', 'ICS 141', 'ICS 211', 'ICS 241', 'ICS 314', 'ICS 321', 'ICS 332', 'ICS 355', 'ICS 496'];
const optionPairs = [['ICS 312', 'ICS 331'], ['ICS 313', 'ICS 361'], ['ICS 351', 'ICS 451']];

const securityElectives = ['ICS 423', 'ICS 425', 'ICS 426', 'ICS 428', 'ICS 455', 'ICS 495', 'ECE 406'];

const generalYears: Record<PlanYear, string[]> = {
  1: ['ICS 111', 'ICS 141', 'ICS 211', ...calcI, ...calcII, 'MATH 140X'],
  2: ['ICS 212', 'ICS 215', 'ICS 241', 'ICS 311', 'ECE 367', 'ICS 314'],
  3: ['ICS 321', 'ICS 355', ...optionPairs.flat(), 'MATH 307', 'MATH 372'],
  4: ['ICS 332', 'ICS 496'],
};
const dataScienceYears: Record<PlanYear, string[]> = {
  1: ['ICS 111', 'ICS 211', ...calcI, ...calcII, 'MATH 140X', 'MATH 301'],
  2: ['ICS 212', 'ICS 235', 'ICS 311', 'ECE 367', 'ICS 314', 'MATH 372'],
  3: ['ICS 321', 'ICS 355', 'ICS 434', 'ICS 484', 'MATH 307', 'MATH 311'],
  4: ['ICS 435', 'ICS 438'],
};
const securityYears: Record<PlanYear, string[]> = {
  ...generalYears,
  1: [...generalYears[1], 'ICS 222'],
  3: ['ICS 321', 'ICS 355', 'ICS 312', 'ICS 331', 'ICS 332', 'ICS 351', 'ICS 451', 'MATH 307', 'MATH 372'],
  4: securityElectives,
};

const physicsI = ['PHYS 151', 'PHYS 170'];
const physicsILab = ['PHYS 151L', 'PHYS 170L'];
const physicsII = ['PHYS 152', 'PHYS 272'];
const physicsIILab = ['PHYS 152L', 'PHYS 272L'];
const requirementTitles: Record<string, string> = {
  ...RELATED_COURSE_TITLES,
  'CHEM 131': 'Preparation for General Chemistry',
  'CHEM 161': 'General Chemistry I',
  'CHEM 161L': 'General Chemistry Lab I',
  'CHEM 162': 'General Chemistry II',
  'CHEM 162L': 'General Chemistry Lab II',
  'MATH 134': 'Precalculus I',
  'MATH 140X': 'Precalculus',
  'PHYS 151': 'College Physics I',
  'PHYS 151L': 'College Physics Laboratory I',
  'PHYS 152': 'College Physics II',
  'PHYS 152L': 'College Physics Laboratory II',
  'PHYS 170': 'General Physics I',
  'PHYS 170L': 'General Physics Laboratory I',
  'PHYS 272': 'General Physics II',
  'PHYS 272L': 'General Physics Laboratory II',
  'ECE 367': 'Computer Data Structures and Algorithms',
};

export function getScheduleCourseProgress(completions: Completion[]) {
  const grades = new Map(completions.map(({ courseCode, grade }) => [normalize(courseCode), grade?.trim().toUpperCase() ?? null]));
  return {
    grades,
    completed: (code: string) => hasCredit(grades.get(code)),
    verifiesPrerequisites: (code: string, text: string) => qualifies(code, text, grades),
  };
}

export function getScheduleRecommendations(major: string | null, completions: Completion[], catalog = allCourses) {
  const { grades: completion, completed } = getScheduleCourseProgress(completions);
  const pathway = DEGREE_PATHWAYS.find(({ key }) => key === major);
  const samplePlan = getSamplePlan(pathway?.key);
  const isBA = pathway?.key.startsWith('ba-');
  const isDataScience = pathway?.key.endsWith('-ds');
  const isSecurity = pathway?.key.endsWith('-sec');
  const freshman = ![...completion.values()].some(hasCredit);
  const yearPlan = isDataScience ? dataScienceYears : isSecurity ? securityYears : generalYears;
  const courseYears = new Map<string, SchedulePlanYear[]>(planYears.flatMap((year) => yearPlan[year].map((code) => [code, [year]])));
  if (isBA) {
    courseYears.set('ICS 222', [1]);
    courseYears.set('ICS 355', [2]);
    courseYears.set('ICS 332', [3]);
    courseYears.set('ICS 241', [1, 2]);
    if (pathway?.key === 'ba-ics-ccm') {
      for (const code of ['ICS 110D', 'MATH 301']) courseYears.set(code, [1]);
      for (const code of ['ICS 235', 'ICS 369', 'MATH 372']) courseYears.set(code, [2]);
      for (const code of ['ICS 481', 'MATH 307', 'MATH 311']) courseYears.set(code, [3]);
      courseYears.set('ICS 487', [4]);
    }
  }
  const name = pathway?.label ?? 'Computer Science BS · General Track';
  const items = new Map<string, { reason: string; limits: string[] }>();
  const limits: Record<string, number> = {};
  function add(codes: string[], reason: string, limit?: string) {
    for (const code of codes) {
      items.set(code, { reason, limits: limit ? [limit] : [] });
    }
  }
  function slot(id: string, codes: string[], reason: string, count = 1) {
    const remaining = count - codes.filter(completed).length;
    if (remaining > 0) {
      limits[id] = remaining;
      add(codes, reason, id);
    } else {
      add(codes.filter(completed), reason);
    }
  }

  const core = isBA
    ? pathway?.requirements?.find(({ title }) => title === 'Core Courses')?.courses ?? []
    : isDataScience
      ? ['ICS 111', 'ICS 211', 'ICS 212', 'ICS 235', 'ICS 314', 'ICS 321', 'ICS 355', 'ICS 434', 'ICS 435', 'ICS 438', 'ICS 484']
      : isSecurity ? generalCore.filter((code) => !['ICS 332', 'ICS 496'].includes(code)).concat('ICS 222') : generalCore;
  const generalMathSubstitution = !isBA && !isDataScience && !isSecurity && ['MATH 301', 'MATH 372'].every(completed);
  const groupedCore = ['ICS 212', 'ICS 215', 'ICS 311'];
  if (generalMathSubstitution) groupedCore.push('ICS 141', 'ICS 241');
  add(core.filter((code) => !groupedCore.includes(code)), 'Core requirement');
  slot('algorithms', ['ICS 311', 'ECE 367'], 'Algorithms requirement');
  if (isDataScience || (isBA && !isSecurity)) add(['ICS 212'], 'Core requirement');
  else slot('programming', ['ICS 212', 'ICS 215'], 'Programming requirement option');

  if (isDataScience) {
    add(['MATH 301', 'MATH 372'], 'Required math');
    slot('statistics', ['MATH 307', 'MATH 311'], 'Required math option');
  } else if (generalMathSubstitution) {
    slot('statistics', ['MATH 307'], 'Required math after the discrete-math substitution');
  } else if (!isBA) {
    slot('statistics', ['MATH 307', 'MATH 372'], 'Required math option');
  }
  if (pathway?.key === 'ba-ics-ccm') {
    add(['MATH 301', 'MATH 372'], 'Required math');
    slot('statistics', ['MATH 307', 'MATH 311'], 'Required math option');
  }
  // The sample plans show Calculus I and II as related courses. The BA
  // General Track lists calculus here as preparation for the ICS sequence.
  if (calcII.some(completed)) add(calcI.filter(completed), 'Calculus I option');
  else slot('calculus-i', calcI, 'Calculus I option');
  slot('calculus-ii', calcII, 'Calculus II option');
  if (limits['calculus-i'] && !completed('MATH 140X')) {
    add(['MATH 140X'], 'Prep for MATH 241 or MATH 215');
    if (!completed('MATH 161')) {
      courseYears.set('MATH 134', [1]);
      add(['MATH 134'], 'Prep for MATH 140X');
    }
  }

  if (!isBA) {
    const chemistryYear = 4;
    const chemistry = ['CHEM 161', 'CHEM 161L', 'CHEM 162', 'CHEM 162L'];
    for (const code of chemistry) courseYears.set(code, [chemistryYear]);
    add(chemistry, 'BS chemistry');
    if (!completed('CHEM 161') && !['CHEM 131', 'CHEM 151'].some((code) => grades.indexOf(completion.get(code) ?? '') >= grades.indexOf('C'))) {
      courseYears.set('CHEM 131', [chemistryYear]);
      add(['CHEM 131'], 'Prep for CHEM 161');
    }

    for (const code of [...physicsI, ...physicsILab]) courseYears.set(code, [2]);
    for (const code of [...physicsII, ...physicsIILab]) courseYears.set(code, [isDataScience ? 3 : 2]);
    slot('physics-i', physicsI, 'BS physics option');
    slot('physics-i-lab', physicsILab, 'BS physics lab option');
    slot('physics-ii', physicsII, 'BS physics option');
    slot('physics-ii-lab', physicsIILab, 'BS physics lab option');
  }

  if (isSecurity) {
    if (!isBA) slot('systems', ['ICS 312', 'ICS 331', 'ICS 332'], 'Security track option');
    else add(['ICS 222', 'ICS 355'], 'Core requirement');
    slot('networks', ['ICS 351', 'ICS 451'], 'Security track option');
    slot('security', securityElectives, 'Security elective', 4);
    if (isBA) for (const code of securityElectives) courseYears.set(code, [3, 4]);
  } else if (!isSecurity && !isDataScience && (!isBA || pathway?.key === 'ba-ics')) {
    if (isBA) add(['ICS 222', 'ICS 355'], 'Core requirement');
    limits['ics-options'] = 2 - optionPairs.filter((pair) => pair.some(completed)).length;
    if (limits['ics-options'] > 0) optionPairs.forEach((pair, index) => {
      slot(`ics-option-${index}`, pair, 'Degree option');
      for (const code of pair) items.get(code)?.limits.push('ics-options');
    });
    else add(optionPairs.flat().filter(completed), 'Degree option');
  }

  if ((!isBA || pathway?.key === 'ba-ics') && !isDataScience && !isSecurity) {
    const electives = [...new Set(catalog.map(({ code }) => code))]
      .filter((code) => /^ICS 4\d{2}[A-Z]?$/.test(code) && !courseYears.has(code));
    slot('upper-division', electives, 'Upper-division elective', isBA ? 1 : 4);
    for (const code of electives) courseYears.set(code, [4]);
  }

  const graduateCourses = [...new Set(catalog.filter(({ code, crn }) => (
    crn && code.startsWith('ICS ') && courseStatus(code) === 'Graduate'
  )).map(({ code }) => code))];
  add(graduateCourses, 'Graduate course');
  for (const code of graduateCourses) courseYears.set(code, ['graduate']);

  const tagsByCourse = new Map<string, Set<string>>();
  for (const row of catalog) {
    if (!row.crn) continue;
    const tags = sectionGenEdTags(row.attrCodes);
    if (!tags.length) continue;
    const known = tagsByCourse.get(row.code) ?? new Set<string>();
    for (const tag of tags) known.add(tag);
    tagsByCourse.set(row.code, known);
  }
  const completedGlobal = new Set<string>();
  for (const [code, tags] of tagsByCourse) {
    if (completed(code)) for (const tag of globalTags) if (tags.has(tag)) completedGlobal.add(tag);
  }
  limits['global-foundations'] = Math.max(0, 2 - completedGlobal.size);
  for (const tag of globalTags) limits[tag] = completedGlobal.has(tag) ? 0 : 1;

  for (const [code, years] of samplePlanCourseYears(samplePlan)) courseYears.set(code, years);

  const browseOnly = new Set<string>();
  for (const year of planYears) {
    for (const code of generalYears[year]) {
      if (courseStatus(code) !== 'Core' || items.has(code)) continue;
      browseOnly.add(code);
      add([code], 'ICS core');
      if (!courseYears.has(code)) courseYears.set(code, [year]);
    }
  }

  // Exclude the entire degree plan even if a requirement is in another year,
  // already filled by an alternative, or unavailable in this catalog term.
  const degreeCourses = new Set([
    ...courseYears.keys(), ...(pathway?.courses ?? []),
    'MATH 134', 'MATH 140X', ...(!isBA ? ['CHEM 131'] : []),
  ]);
  const genEdOnly = new Set<string>();
  for (const [code, tags] of tagsByCourse) {
    if (code.startsWith('ICS ') || degreeCourses.has(code) || items.has(code)) continue;
    const fg = globalTags.filter((tag) => tags.has(tag));
    add([code], fg.join(' / '));
    genEdOnly.add(code);
    courseYears.set(code, [...planYears]);
    if (fg.length) items.get(code)?.limits.push('global-foundations', ...fg);
    // One filler per designation keeps Gen Eds from crowding out sample-plan courses.
    // DA, DH and DL share one limit: the sample plan asks for a single Arts/Humanities/Literature course.
    const fillers = new Set(fillerTags.filter((fillerTag) => tags.has(fillerTag)).map((tag) => ['DH', 'DL'].includes(tag) ? 'DA' : tag));
    for (const tag of fillers) {
      limits[`filler-${tag}`] = 1;
      items.get(code)?.limits.push(`filler-${tag}`);
    }
  }

  function categoryOf(code: string): Recommendation['category'] {
    if (genEdOnly.has(code)) return 'Gen Eds';
    return code.startsWith('ICS ') ? 'ICS' : 'Requirements';
  }

  const listed = new Map<string, IcsCourse[]>();
  const available = new Set<string>();
  const offered = new Map<string, IcsCourse[]>();
  const review = new Map<string, IcsCourse[]>();
  for (const row of catalog) {
    if (!items.has(row.code) || !courseYears.has(row.code)) continue;
    const rows = listed.get(row.code) ?? [];
    rows.push(row);
    listed.set(row.code, rows);
    if (row.closed || !(Number(row.seatsOpen) > 0) || row.schedule?.split(' + ').includes('TBA')) continue;
    const section = parseSection(row);
    if (!section || section.meetings.some(({ days }) => days.includes('Sat') || days.includes('Sun'))) continue;
    available.add(row.code);
    const tags = sectionGenEdTags(row.attrCodes);
    const text = row.prerequisites?.trim() ?? '';
    const genEd = genEdOnly.has(row.code);
    if (genEd && !tags.length) continue;
    const alreadyCoveredFg = tags.some((tag) => globalTags.includes(tag))
      && (!limits['global-foundations'] || tags.some((tag) => globalTags.includes(tag) && completedGlobal.has(tag)));
    const restricted = genEd && enrollmentRestriction.test(row.notes ?? '');
    const publishedIntro = genEd && !text && !tags.includes('HSL') && !tags.includes('FW')
      && (knownIntroGlobal.has(row.code) || (row.description && !enrollmentRestriction.test(row.description)));
    // A lab lists its lecture as "(or concurrent)"; the Generator always schedules the two together.
    const concurrent = new Set(isLab(row.code) ? [...text.matchAll(/([A-Z]{2,5} \d{3}[A-Z]?)(?:\s+\(or concurrent\))/g)].map(([, code]) => code) : []);
    const verified = qualifies(row.code, text, completion, concurrent) || publishedIntro;
    const bucket = verified && !restricted && !(genEd && alreadyCoveredFg) ? offered : review;
    const sections = bucket.get(row.code) ?? [];
    const { code, title, crn, section: number, credits, schedule, participation, attrCodes } = row;
    sections.push({ code, title, crn, section: number, credits, schedule, participation, prerequisites: text, attrCodes: sectionGenEdTags(attrCodes) });
    bucket.set(code, sections);
  }

  const recommendations: Recommendation[] = [...items].flatMap(([code, { reason, limits: courseLimits }]) => {
    const sections = offered.get(code) ?? [];
    const years = courseYears.get(code);
    const category = categoryOf(code);
    const genEdTags = [...(tagsByCourse.get(code) ?? [])];
    if (!years) return [];
    const records = listed.get(code) ?? [];
    const title = sections[0]?.title ?? records[0]?.title ?? requirementTitles[code] ?? code;
    const prerequisites = [...new Set(records.flatMap(({ prerequisites: text }) => text ? [text] : []))];
    const sectionsToReview = review.get(code) ?? [];
    const prerequisiteCodesByCrn = Object.fromEntries(records.flatMap((row) => row.crn
      ? [[row.crn, prerequisiteCourseCodes(code, row.prerequisites?.trim() ?? '')]] : []));
    const prerequisiteCourses = [...new Set(prerequisites.flatMap((text) => prerequisiteCourseCodes(code, text)))].map((required) => ({
      code: required, recorded: completion.has(required), grade: completion.get(required) ?? null,
    }));
    const core = category === 'ICS' && (courseStatus(code) === 'Core' || reason === 'Core requirement' || reason === 'Programming requirement option');
    const alreadyCompleted = completed(code);
    return [{ code, title, category, reason, years, limits: alreadyCompleted ? [] : courseLimits,
      sections: alreadyCompleted ? [] : sections, available: available.has(code), prerequisites, core, completed: alreadyCompleted,
      retakeSections: alreadyCompleted ? sections : undefined, browseOnly: browseOnly.has(code),
      sectionsToReview, prerequisiteCourses, prerequisiteCodesByCrn,
      genEdTags }];
  });
  const majorYears = recommendations.filter(({ category, sections, browseOnly: onlyBrowse }) => category !== 'Gen Eds' && sections.length && !onlyBrowse).flatMap(({ years }) => years);
  const initialYear = freshman ? 1 : planYears.find((year) => majorYears.includes(year)) ?? 1;
  const planSource = isBA ? 'https://www.ics.hawaii.edu/academics/undergraduate-programs/ba/'
    : 'https://manoa.hawaii.edu/ovpae/programsheets/archives/2024-25/index.html';
  return { name, freshman, initialYear, samplePlan, planSource, recommendations, limits, degreeCourses: [...degreeCourses] };
}