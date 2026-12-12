import { planYears, type PlanYear } from './schedule-builder';

type YearPlan = { fall: string[]; spring: string[] };
export type SamplePlan = Record<PlanYear, YearPlan>;
export const samplePlanCourseCode = /(\b[A-Z]{2,5} \d{3}[A-Z]?\b(?!\+))/g;

const calculusI = 'MATH 215, MATH 241, or MATH 251A';
const calculusII = 'MATH 242 or MATH 252A';
const algorithms = 'ICS 311 (or ECE 367)';
const bsProgramming = 'ICS 212 or ICS 215';
const bsStatistics = 'MATH 307 or MATH 372';
const globalStudies = 'Global & Multicultural Perspectives (FG)';
const arts = 'Arts, Humanities, or Literature (DA/DH/DL)';
const socialScience = 'Social Sciences (DS)';
const optionPair = 'ICS 312 or ICS 331, ICS 313 or ICS 361, or ICS 351 or ICS 451';
const physicsI = 'PHYS 151 with PHYS 151L, or PHYS 170 with PHYS 170L';
const physicsII = 'PHYS 152 with PHYS 152L, or PHYS 272 with PHYS 272L';
const chemistryI = 'CHEM 161 with CHEM 161L';
const chemistryII = 'CHEM 162 with CHEM 162L';
const language = (level: number) => `Hawaiian or Second Language ${level}`;
const writing = 'Written Communication (FW)';

// UH Mānoa's archived 2024–25 BS sample plans provide the semester sequence.
// https://manoa.hawaii.edu/ovpae/programsheets/archives/2024-25/index.html
const bsGeneral: SamplePlan = {
  1: { fall: ['ICS 111', calculusI, writing, globalStudies], spring: ['ICS 141', 'ICS 211', calculusII, globalStudies, socialScience] },
  2: { fall: [bsProgramming, 'ICS 241', physicsI, arts, language(101)], spring: [algorithms, 'ICS 314', physicsII, arts, language(102)] },
  3: { fall: ['ICS 321', optionPair, bsStatistics, socialScience, language(201)],
    spring: ['ICS 355', 'A second ICS option from a different pair', '300-level or higher DA/DH/DL', 'Biological Science (DB)', language(202)] },
  4: { fall: ['ICS 332', 'Two ICS 400-level electives', chemistryI, '300-level or higher elective'],
    spring: ['ICS 496', 'Two ICS 400-level electives', chemistryII] },
};

const bsDataScience: SamplePlan = {
  1: { fall: bsGeneral[1].fall, spring: ['ICS 211', calculusII, 'MATH 301', globalStudies, arts] },
  2: { fall: ['ICS 212', 'ICS 235', 'MATH 372', socialScience, language(101)], spring: [algorithms, 'ICS 314', physicsI, language(102)] },
  3: { fall: ['ICS 321', 'ICS 355', 'MATH 307 or MATH 311', physicsII, language(201)],
    spring: ['ICS 434', 'ICS 484', arts, 'Biological Science (DB)', language(202)] },
  4: { fall: ['ICS 438', 'One approved Data Science elective', chemistryI, socialScience, '300-level or higher elective'],
    spring: ['ICS 435', 'Two approved Data Science electives', chemistryII] },
};

const bsSecurity: SamplePlan = {
  1: { fall: bsGeneral[1].fall, spring: ['ICS 141', 'ICS 211', 'ICS 222', calculusII, globalStudies] },
  2: { fall: [bsProgramming, 'ICS 241', physicsI, language(101)],
    spring: [algorithms, 'ICS 314', physicsII, socialScience, arts, language(102)] },
  3: { fall: ['ICS 321', 'ICS 355', bsStatistics, '300-level or higher Social Sciences', language(201)],
    spring: ['ICS 312, ICS 331, or ICS 332', 'ICS 351 or ICS 451', 'Biological Science (DB)', language(202), '300-level or higher elective'] },
  4: { fall: ['Two Security Science electives', chemistryI, '300-level or higher DA/DH/DL', '300-level or higher elective'],
    spring: ['Two Security Science electives', chemistryII, '300-level or higher elective'] },
};

// BA examples sequence the department's listed requirements. The student's
// approved concentration and placement determine the individual BA plan.
// https://www.ics.hawaii.edu/academics/undergraduate-programs/ba/
const baGeneral: SamplePlan = {
  1: { fall: ['ICS 111', calculusI, writing, globalStudies], spring: ['ICS 141', 'ICS 211', calculusII, globalStudies, arts] },
  2: { fall: ['ICS 212', 'ICS 241', language(101), socialScience], spring: [algorithms, 'ICS 314', 'ICS 222', language(102), arts] },
  3: { fall: ['ICS 321', optionPair, language(201), 'Approved concentration course'],
    spring: ['ICS 332', 'ICS 355', 'A second ICS option from a different pair', language(202)] },
  4: { fall: ['ICS 400-level elective', 'Approved concentration courses', 'Remaining Gen Ed and Focus requirements'],
    spring: ['Remaining approved concentration courses and electives'] },
};

const baSecurity: SamplePlan = {
  1: { fall: baGeneral[1].fall, spring: [...baGeneral[1].spring, 'ICS 222'] },
  2: { fall: [bsProgramming, 'ICS 241', language(101), socialScience], spring: [algorithms, 'ICS 314', 'ICS 355', language(102), arts] },
  3: { fall: ['ICS 321', 'ICS 332', language(201), 'Security Science elective'],
    spring: ['ICS 351 or ICS 451', language(202), 'Security Science elective'] },
  4: { fall: ['Security Science elective', 'Remaining Gen Ed and Focus requirements'],
    spring: ['Security Science elective', 'Remaining electives'] },
};

const baMedia: SamplePlan = {
  1: { fall: ['ICS 110D', 'ICS 111', calculusI, writing, globalStudies], spring: ['ICS 211', calculusII, 'MATH 301', globalStudies] },
  2: { fall: ['ICS 212', 'ICS 235', 'MATH 372', language(101)], spring: [algorithms, 'ICS 314', 'ICS 369', language(102)] },
  3: { fall: ['ICS 321', 'ICS 355', 'MATH 307 or MATH 311', language(201)],
    spring: ['ICS 481', 'Creative Computational Media elective', language(202)] },
  4: { fall: ['ICS 487', 'Creative Computational Media electives', 'Remaining Gen Ed and Focus requirements'],
    spring: ['Creative Computational Media electives', 'Remaining electives'] },
};

export function getSamplePlan(pathway?: string) {
  switch (pathway) {
    case 'bs-ms-cs-ds': return bsDataScience;
    case 'bs-ms-cs-sec': return bsSecurity;
    case 'ba-ics': return baGeneral;
    case 'ba-ics-sec': return baSecurity;
    case 'ba-ics-ccm': return baMedia;
    default: return bsGeneral;
  }
}

export function samplePlanCourseYears(plan: SamplePlan) {
  const yearsByCourse = new Map<string, PlanYear[]>();
  for (const year of planYears) {
    const { fall, spring } = plan[year];
    const codes = new Set([...fall, ...spring].flatMap((line) => line.match(samplePlanCourseCode) ?? []));
    for (const code of codes) yearsByCourse.set(code, [...(yearsByCourse.get(code) ?? []), year]);
  }
  return yearsByCourse;
}
function academicYearEnd(term: string | null) {
  const match = /^(fall|spring|summer)\s+(\d{4})$/i.exec(term?.trim() ?? '');
  if (!match) return null;
  const [, season, year] = match;
  return Number(year) + (season.toLowerCase() === 'fall' ? 1 : 0);
}

export function planYearFromGraduation(expectedGrad: string | null, scheduleTerm: string): PlanYear | null {
  const graduationYear = academicYearEnd(expectedGrad);
  const scheduleYear = academicYearEnd(scheduleTerm);
  if (graduationYear === null || scheduleYear === null) return null;

  // Graduation falls in the final year of the four-year sample plan.
  const yearsRemaining = Math.min(planYears.length - 1, Math.max(0, graduationYear - scheduleYear));
  return planYears[planYears.length - 1 - yearsRemaining];
}

// Plan lines that name a designation, e.g. "Social Sciences (DS)" or "Hawaiian or Second Language 201".
const lineDesignations = (line: string) => {
  const tags = /(?:\(|\s)([A-Z]{2,3}(?:\/[A-Z]{2,3})*)\)?$/.exec(line)?.[1].split('/');
  return tags?.flatMap((tag) => tag === 'FG' ? ['FGA', 'FGB', 'FGC'] : [tag]);
};

const courseLevel = (code: string) => Number(/\d{3}/.exec(code)?.[0]);

/**
 * Which sample-plan lines the student's completed courses already cover, keyed "year:semester:index" to the
 * course that covers it. `designations` maps a designation (WI, FGA, HSL...) to completed courses carrying it.
 * A completed course covers one designation line (a Foundations course can't also count elsewhere), in plan order.
 * A language course also covers the lower language levels (201 covers 101 and 102).
 */
export function completedPlanLines(plan: SamplePlan, designations: Record<string, string[]>) {
  const covered = new Map<string, string>();
  const used = new Set<string>();
  for (const year of planYears) {
    for (const semester of ['fall', 'spring'] as const) {
      plan[year][semester].forEach((line, index) => {
        const language = /^Hawaiian or Second Language (\d{3})$/.exec(line);
        if (language) {
          const course = designations.HSL?.find((code) => courseLevel(code) >= Number(language[1]));
          if (course) covered.set(`${year}:${semester}:${index}`, course);
          return;
        }
        const tags = lineDesignations(line);
        const minLevel = /^300-level/.test(line) ? 300 : 0;
        const course = tags?.flatMap((tag) => designations[tag] ?? []).find((code) => !used.has(code) && courseLevel(code) >= minLevel);
        if (course) {
          used.add(course);
          covered.set(`${year}:${semester}:${index}`, course);
        }
      });
    }
  }
  return covered;
}

/**
 * Designations the sample plan still asks for in a year, after the courses already completed. Gen Eds outside this
 * list aren't needed. Value is the lowest course level that counts (300 for "300-level or higher" lines).
 */
export function neededDesignations(plan: SamplePlan, year: PlanYear, designations: Record<string, string[]>, wiRemaining = false, throughSemester?: 'fall' | 'spring') {
  const covered = completedPlanLines(plan, designations);
  const needed = new Map<string, number>();
  const need = (tag: string, level: number) => needed.set(tag, Math.min(needed.get(tag) ?? level, level));
  // Every line up to the term being scheduled: earlier years and semesters that weren't fulfilled count as catch-up.
  for (const lineYear of planYears.filter((planYear) => planYear <= year)) for (const semester of ['fall', 'spring'] as const) {
    if (lineYear === year && throughSemester === 'fall' && semester === 'spring') continue;
    plan[lineYear][semester].forEach((line, index) => {
      if (covered.has(`${lineYear}:${semester}:${index}`)) return;
      const level = /^300-level/.test(line) ? 300 : 0;
      if (/^Hawaiian or Second Language/.test(line)) need('HSL', 0);
      else if (/DA\/DH\/DL/.test(line)) for (const tag of ['DA', 'DH', 'DL']) need(tag, level);
      else for (const tag of lineDesignations(line) ?? []) if (!tag.startsWith('FG')) need(tag, level);
    });
  }
  if (wiRemaining) need('WI', 0);
  return needed;
}
