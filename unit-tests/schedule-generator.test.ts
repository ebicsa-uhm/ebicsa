import { describe, expect, it } from 'vitest';
import type { IcsCourse } from '../src/data/icsCourses';
import { generateRecommendedSchedules, parseSection, scheduleQuality } from '../src/lib/schedule-builder';
import { planYearFromGraduation } from '../src/lib/schedule-plan';
import { confirmedPrerequisiteCodes, getScheduleRecommendations, type Recommendation } from '../src/lib/schedule-recommendations';

function section(code: string, schedule = 'M 9:00 AM - 10:00 AM', prerequisites?: string): IcsCourse {
  return { code, title: code, crn: code, credits: '3', seatsOpen: 1, schedule, prerequisites };
}

const eligible = (plan: ReturnType<typeof getScheduleRecommendations>) => plan.recommendations.filter(({ sections }) => sections.length);
const grades = (...codes: string[]) => codes.map((courseCode) => ({ courseCode, grade: 'B' }));
const preferences = { days: ['Mon', 'Tue'], start: 8 * 60, end: 12 * 60, format: '' };

describe('Generator default plan year', () => {
  it('uses the academic year of the catalog term and expected graduation', () => {
    expect(planYearFromGraduation('Spring 2030', 'Spring 2027')).toBe(1);
    expect(planYearFromGraduation('Spring 2029', 'Spring 2027')).toBe(2);
    expect(planYearFromGraduation('Fall 2027', 'Spring 2027')).toBe(3);
    expect(planYearFromGraduation('Summer 2028', 'Fall 2027')).toBe(4);
  });

  it('bounds estimates to the sample plan and leaves missing dates to the existing fallback', () => {
    expect(planYearFromGraduation('Spring 2035', 'Spring 2027')).toBe(1);
    expect(planYearFromGraduation('Spring 2026', 'Spring 2027')).toBe(4);
    expect(planYearFromGraduation(null, 'Spring 2027')).toBeNull();
    expect(planYearFromGraduation('2030', 'Spring 2027')).toBeNull();
  });
});

describe('Generator course eligibility', () => {
  it('accepts checklist completions for planning and still enforces recorded grades and open seats', () => {
    const catalog = [
      section('ICS 111', undefined, 'Recommended: computer experience'),
      section('ICS 211', undefined, 'ICS 111 (C or better)'),
      { ...section('ICS 141', undefined, 'MATH 241'), seatsOpen: 0 },
      section('ICS 314', undefined, 'See department'),
    ];
    expect(eligible(getScheduleRecommendations(null, [{ courseCode: 'ICS111', grade: null }], catalog))
      .map(({ code }) => code)).toEqual(['ICS 211']);
    expect(eligible(getScheduleRecommendations(null, [{ courseCode: 'ICS 111', grade: 'C-' }], catalog))).toEqual([]);
    expect(eligible(getScheduleRecommendations(null, [], catalog)).map(({ code }) => code)).toEqual(['ICS 111']);
    expect(eligible(getScheduleRecommendations(null, [...grades('ICS 111', 'MATH 241')], catalog)).map(({ code }) => code)).toEqual(['ICS 211']);
  });

  it('keeps completed core and degree options available to browse without filling a new schedule', () => {
    const catalog = [
      section('ICS 111', undefined, 'Recommended: computer experience'),
      section('MATH 307', undefined, 'MATH 241'),
      section('MATH 372', undefined, 'MATH 241'),
    ];
    const plan = getScheduleRecommendations(null, grades('ICS 111', 'MATH 241', 'MATH 307'), catalog);
    expect(plan.recommendations.find(({ code }) => code === 'ICS 111')).toMatchObject({
      category: 'ICS', completed: true, sections: [], retakeSections: [expect.objectContaining({ code: 'ICS 111' })],
    });
    expect(plan.recommendations.find(({ code }) => code === 'MATH 307')).toMatchObject({
      category: 'Requirements', years: [3], completed: true, sections: [], limits: [],
      retakeSections: [expect.objectContaining({ code: 'MATH 307' })],
    });
    expect(plan.recommendations.some(({ code }) => code === 'MATH 372')).toBe(false);
    expect(generateRecommendedSchedules(plan.recommendations, [], 6, plan.limits, preferences).schedules).toEqual([]);
  });

  it('keeps unverified core courses visible and limits confirmations to prerequisites for the saved section', () => {
    const intro = { ...section('ICS 111', undefined, 'Recommended: computer experience'), crn: '50001' };
    const course = { ...section('ICS 211', undefined, 'ICS 111 (C or better)'), crn: '50002' };
    const catalog = [intro, course];
    const plan = getScheduleRecommendations(null, [], catalog);
    expect(plan.recommendations.find(({ code }) => code === 'ICS 211')).toMatchObject({
      core: true, sections: [], sectionsToReview: [expect.objectContaining({ crn: '50002' })],
      prerequisiteCourses: [{ code: 'ICS 111', recorded: false, grade: null }],
    });
    const claims = [{ crn: '50002', codes: ['ICS 111'] }];
    expect(confirmedPrerequisiteCodes(['50002'], claims, catalog)).toEqual(['ICS 111']);
    expect(confirmedPrerequisiteCodes(['50001'], claims, catalog)).toBeNull();
    expect(confirmedPrerequisiteCodes(['50001', '50002'], claims, catalog)).toBeNull();
    expect(confirmedPrerequisiteCodes(['50002'], [{ crn: '50002', codes: ['ICS 141'] }], catalog)).toBeNull();
  });

  it('requires one of the published math paths for ICS 311', () => {
    const catalog = [section('ICS 311', undefined, 'ICS 211 (C or better); see department for additional prerequisites')];
    expect(eligible(getScheduleRecommendations(null, grades('ICS 211'), catalog))).toEqual([]);
    expect(eligible(getScheduleRecommendations(null, grades('ICS 211', 'ICS 241', 'MATH 242'), catalog))).toHaveLength(1);
    expect(eligible(getScheduleRecommendations(null, grades('ICS 211', 'MATH 301', 'MATH 372'), catalog))).toHaveLength(1);
  });

  it('shows first-year Foundations without placement-only courses or weekend sections', () => {
    const catalog = [
      section('ICS 111', undefined, 'Recommended: computer experience'),
      section('ICS 211', undefined, 'ICS 111 (C or better)'),
      { ...section('ENG 100'), attrCodes: ['FW'] },
      { ...section('ANTH 151'), attrCodes: ['FGA'] },
      { ...section('OCN 105', 'S 9:00 AM - 10:00 AM'), attrCodes: ['FGA'] },
      { ...section('ANTH 152'), attrCodes: ['FGB'] },
      section('MATH 241', undefined, 'MATH 140X or MATH 215 or placement exam'),
    ];
    const freshman = getScheduleRecommendations(null, [], catalog);
    expect(freshman.initialYear).toBe(1);
    expect(eligible(freshman).map(({ code, years }) => [code, years])).toEqual([
      ['ICS 111', [1]], ['ANTH 151', [1, 2, 3, 4]], ['ANTH 152', [1, 2, 3, 4]],
    ]);
    expect(freshman.limits).toMatchObject({ FGA: 1, FGB: 1, 'global-foundations': 2 });
    const progressing = getScheduleRecommendations(null, grades('ICS 111', 'OCN 105', 'MATH 140X'), catalog);
    expect(eligible(progressing).map(({ code }) => code)).toEqual(['ICS 211', 'MATH 241', 'ANTH 152']);
  });

  it('copies only published Gen Ed designations and keeps Focus tags attached to their CRNs', () => {
    const tagSection = (code: string, attrCodes: string[], crn = code): IcsCourse => ({
      ...section(code), crn, attrCodes, description: 'Introduction to the subject.',
    });
    const catalog = [
      tagSection('GEN 101', ['TXT0']),
      tagSection('PHIL 131', ['FGB']),
      tagSection('ASAN 301', ['H', 'HAP'], '10002'),
      tagSection('ASAN 301', ['W', 'WI'], '10003'),
      tagSection('ASAN 301', [], '10004'),
      { ...tagSection('FIL 102', ['HSL']), prerequisites: 'FIL 101 or consent' },
      tagSection('ENG 100', ['FW']),
    ];
    const courses = getScheduleRecommendations(null, grades('FIL 101'), catalog).recommendations;
    expect(courses.find(({ code }) => code === 'GEN 101')).toBeUndefined();
    expect(courses.find(({ code }) => code === 'ENG 100')).toMatchObject({
      genEdTags: ['FW'], sections: [], sectionsToReview: [{ crn: 'ENG 100', attrCodes: ['FW'] }],
    });
    expect(courses.find(({ code }) => code === 'PHIL 131')).toMatchObject({ genEdTags: ['FGB'] });
    expect(courses.find(({ code }) => code === 'FIL 102')).toMatchObject({ genEdTags: ['HSL'], sections: [{ crn: 'FIL 102' }] });
    const focus = courses.find(({ code }) => code === 'ASAN 301');
    expect(focus?.genEdTags).toEqual(['HAP', 'WI']);
    expect(focus?.sections.map(({ crn, attrCodes }) => [crn, attrCodes])).toEqual([
      ['10002', ['HAP']], ['10003', ['WI']],
    ]);
  });

  it('lists unmet BS requirements and prep courses while keeping unverified sections out of generation', () => {
    const chemistry = 'C (not C-) in CHEM 131 or C (not C-) in CHEM 151 or successful completion of placement exam, or consent';
    const catalog = [
      section('CHEM 161', undefined, chemistry),
      section('CHEM 162', undefined, 'C (not C-) or better in CHEM 161'),
      section('MATH 140X', undefined, 'MATH 134 or MATH 161 or placement exam'),
      section('MATH 241', undefined, 'MATH 140X or MATH 215 or placement exam'),
    ];
    const bs = getScheduleRecommendations(null, [], catalog);
    expect(bs.recommendations).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'CHEM 161', years: [4], category: 'Requirements', available: true, sections: [], prerequisites: [chemistry] }),
      expect.objectContaining({ code: 'CHEM 162', years: [4], available: true, sections: [] }),
      expect.objectContaining({ code: 'CHEM 131', reason: 'Prep for CHEM 161', available: false }),
      expect.objectContaining({ code: 'MATH 241', years: [1], available: true, sections: [] }),
      expect.objectContaining({ code: 'MATH 140X', reason: 'Prep for MATH 241 or MATH 215' }),
    ]));
    expect(generateRecommendedSchedules(bs.recommendations, [], 6, bs.limits, preferences).schedules).toEqual([]);
    expect(getScheduleRecommendations('ba-ics', [], catalog).recommendations.some(({ code }) => code.startsWith('CHEM '))).toBe(false);

    const passing = getScheduleRecommendations(null, grades('CHEM 161', 'MATH 140X'), catalog);
    expect(eligible(passing).map(({ code }) => code)).toEqual(['MATH 241', 'CHEM 162']);
    expect(passing.recommendations.some(({ code }) => code === 'CHEM 131' || code === 'MATH 140X')).toBe(false);
  });

  it('keeps tagged ICS courses and requirements from any year out of the Gen Ed pool', () => {
    const tagged = (code: string, attrCodes: string[]) => ({
      ...section(code), attrCodes, description: 'Introduction to the subject.',
    });
    const catalog = [tagged('ICS 101', ['WI']), tagged('MATH 215', ['FQ']), tagged('PHYS 170L', ['DY']),
      tagged('CHEM 162', ['DP']), tagged('FIL 302', ['WI']), tagged('ANTH 152', ['FGB'])];
    const plan = getScheduleRecommendations(null, grades('MATH 241', 'PHYS 151L'), catalog);
    const genEds = plan.recommendations.filter(({ category }) => category === 'Gen Eds');
    expect(genEds.map(({ code }) => code)).toEqual(['FIL 302', 'ANTH 152']);
    expect(plan.recommendations.find(({ code }) => code === 'CHEM 162')).toMatchObject({ category: 'Requirements', years: [4] });
    expect(plan.samplePlan[1].fall).toContain('ICS 111');
    expect(plan.samplePlan[1].spring).toContain('ICS 211');
    expect(plan.samplePlan[4].spring).toContain('CHEM 162 with CHEM 162L');
    const ba = getScheduleRecommendations('ba-ics', [], catalog);
    expect(ba.samplePlan[4].spring.join(' ')).not.toContain('CHEM');
  });

  it('assigns courses to their pathway year without waiving prerequisites', () => {
    const catalog = [
      section('ICS 212', undefined, 'ICS 211 (C or better)'),
      section('ICS 321', undefined, 'ICS 311 or ECE 367 (C) and ICS 314 (C)'),
      section('ICS 332', undefined, 'ICS 311 or ECE 367 (C) and ICS 314 (C)'),
      section('ICS 435', undefined, 'ICS 235 (C or better)'),
    ];
    const completed = grades('ICS 211', 'ICS 311', 'ICS 314', 'ICS 235');
    const plan = getScheduleRecommendations(null, completed, catalog);
    const result = plan.recommendations.map(({ code, years }) => [code, years]);
    expect(plan.initialYear).toBe(2);
    expect(result).toContainEqual(['ICS 212', [2]]);
    expect(result).toContainEqual(['ICS 321', [3]]);
    expect(result).toContainEqual(['ICS 332', [4]]);
    expect(getScheduleRecommendations('bs-ms-cs-sec', completed, catalog).recommendations)
      .toContainEqual(expect.objectContaining({ code: 'ICS 332', years: [3] }));
    expect(getScheduleRecommendations('bs-ms-cs-ds', completed, catalog).recommendations)
      .toContainEqual(expect.objectContaining({ code: 'ICS 435', years: [4] }));
    expect(eligible(getScheduleRecommendations(null, grades('ICS 211', 'ICS 311'), catalog)))
      .not.toContainEqual(expect.objectContaining({ code: 'ICS 332' }));
  });
});

describe('Generator schedule options', () => {
  const courses = [
    { code: 'A', title: 'A', reason: '', category: 'ICS', years: [1], sections: [section('A')], limits: ['choice'] },
    { code: 'B', title: 'B', reason: '', category: 'ICS', years: [1], sections: [section('B', 'T 9:00 AM - 10:00 AM')], limits: [] },
    { code: 'C', title: 'C', reason: '', category: 'ICS', years: [1], sections: [section('C', 'M 11:00 AM - 12:00 PM')], limits: ['choice'] },
    { code: 'D', title: 'D', reason: '', category: 'ICS', years: [1], sections: [section('D', 'T 9:30 AM - 10:30 AM')], limits: [] },
  ] satisfies Recommendation[];

  it('matches the credit target without time conflicts and deduplicates options', () => {
    const { schedules } = generateRecommendedSchedules(courses, ['B'], 6, { choice: 1 }, preferences);
    expect(schedules.map((option) => option.map(({ code }) => code))).toEqual([['B', 'A'], ['B', 'C']]);
  });

  it('falls below the target when requirements share a slot or a section is outside availability', () => {
    const { schedules } = generateRecommendedSchedules(courses, [], 9, { choice: 1 }, { ...preferences, days: ['Mon'] });
    expect(schedules.map((option) => option.map(({ code }) => code))).toEqual([['A'], ['C']]);
  });

  it('requires the preferred course after applying its custom time window', () => {
    const result = generateRecommendedSchedules(courses, ['B'], 6, { choice: 1 }, {
      ...preferences, byCourse: { B: { start: 10 * 60 } },
    });
    expect(result.unavailable).toEqual(['B']);
    expect(result.schedules).toEqual([]);
  });
});

describe('Generator sample-plan priority', () => {
  const course = (code: string, category: Recommendation['category'], schedule: string, limits: string[] = []) => (
    { code, title: code, reason: '', category, years: [3], sections: [section(code, schedule)], limits } satisfies Recommendation
  );
  const codes = (list: Recommendation[], target: number, limits = {}) => generateRecommendedSchedules(list, [], target, limits, preferences)
    .schedules.map((option) => option.map(({ code }) => code).sort());

  it('schedules sample-plan courses before Gen Ed fillers that conflict with them', () => {
    const list = [
      course('DS 101', 'Gen Eds', 'M 9:00 AM - 10:00 AM', ['filler-DS']),
      course('ICS 321', 'ICS', 'M 9:00 AM - 10:00 AM'),
      course('MATH 307', 'Requirements', 'T 9:00 AM - 10:00 AM'),
    ];
    expect(codes(list, 6)).toEqual([['ICS 321', 'MATH 307']]);
  });

  it('adds Gen Ed fillers around the plan courses, one per designation', () => {
    const list = [
      course('ICS 321', 'ICS', 'M 9:00 AM - 10:00 AM'),
      course('DS 101', 'Gen Eds', 'M 10:00 AM - 11:00 AM', ['filler-DS']),
      course('DS 102', 'Gen Eds', 'T 9:00 AM - 10:00 AM', ['filler-DS']),
    ];
    expect(codes(list, 12, { 'filler-DS': 1 }).every((option) => option.includes('ICS 321') && option.length === 2)).toBe(true);
  });

  it('never adds a completed course', () => {
    const plan = getScheduleRecommendations(null, grades('ICS 111', 'MATH 241'), [section('ICS 111'), section('MATH 307', undefined, 'MATH 241')]);
    expect(eligible(plan).map(({ code }) => code)).not.toContain('ICS 111');
  });
});

describe('Generator schedule ranking', () => {
  const course = (code: string, schedules: string[]) => (
    { code, title: code, reason: '', category: 'ICS', years: [1], limits: [],
      sections: schedules.map((time, index) => ({ ...section(code, time), crn: `${code}-${index}` })) } satisfies Recommendation
  );
  const wide = { ...preferences, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], start: 7 * 60, end: 21 * 60 };

  it('puts the compact schedule first even when the spread-out one is found first', () => {
    const list = [
      course('A', ['M 8:00 AM - 9:00 AM', 'T 1:00 PM - 2:00 PM']),
      course('B', ['W 4:00 PM - 5:00 PM', 'T 2:00 PM - 3:00 PM']),
    ];
    const { schedules } = generateRecommendedSchedules(list, [], 6, {}, wide);
    expect(schedules[0].map(({ crn }) => crn).sort()).toEqual(['A-1', 'B-1']);
  });

  it('prefers fewer gaps and fewer campus days over early starts', () => {
    expect(scheduleQuality(parseAll(['M 9:00 AM - 10:00 AM', 'M 10:00 AM - 11:00 AM'])))
      .toBeLessThan(scheduleQuality(parseAll(['M 9:00 AM - 10:00 AM', 'M 2:00 PM - 3:00 PM'])));
    expect(scheduleQuality(parseAll(['M 10:00 AM - 11:00 AM', 'M 11:00 AM - 12:00 PM'])))
      .toBeLessThan(scheduleQuality(parseAll(['M 10:00 AM - 11:00 AM', 'T 11:00 AM - 12:00 PM'])));
  });

  function parseAll(times: string[]) {
    return times.map((time, index) => parseSection({ ...section(`X${index}`, time), crn: `X${index}` })!);
  }
});

describe('Generator labs, priorities and prerequisite order', () => {
  const rec = (code: string, category: Recommendation['category'], schedule: string, extra: Partial<Recommendation> = {}) => (
    { code, title: code, reason: '', category, years: [2], limits: [], sections: [{ ...section(code, schedule), credits: code.endsWith('L') ? '1' : '3' }], ...extra } satisfies Recommendation
  );
  const wide = { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], start: 7 * 60, end: 21 * 60, format: '' };
  const codesOf = (list: Recommendation[], required: string[], target: number, limits = {}) =>
    generateRecommendedSchedules(list, required, target, limits, wide).schedules.map((option) => option.map(({ code }) => code).sort());

  it('always schedules a lecture with its lab, and never either alone', () => {
    const list = [rec('PHYS 151', 'Requirements', 'MW 9:00 AM - 10:00 AM'), rec('PHYS 151L', 'Requirements', 'T 9:00 AM - 11:00 AM')];
    expect(codesOf(list, [], 4)).toEqual([['PHYS 151', 'PHYS 151L']]);
    expect(codesOf(list, ['PHYS 151L'], 4)).toEqual([['PHYS 151', 'PHYS 151L']]);
    // The only lab time overlaps the lecture, so neither can be scheduled.
    const clash = [rec('PHYS 151', 'Requirements', 'MW 9:00 AM - 10:00 AM'), rec('PHYS 151L', 'Requirements', 'M 9:30 AM - 11:00 AM')];
    expect(codesOf(clash, [], 4)).toEqual([]);
  });

  it('counts a lecture and lab pair once against its requirement limits', () => {
    const list = [
      rec('PHYS 151', 'Requirements', 'MW 9:00 AM - 10:00 AM', { limits: ['physics-i'] }),
      rec('PHYS 170', 'Requirements', 'MW 11:00 AM - 12:00 PM', { limits: ['physics-i'] }),
      rec('PHYS 151L', 'Requirements', 'T 9:00 AM - 11:00 AM', { limits: ['physics-i-lab'] }),
      rec('PHYS 170L', 'Requirements', 'T 1:00 PM - 3:00 PM', { limits: ['physics-i-lab'] }),
    ];
    const options = codesOf(list, [], 8, { 'physics-i': 1, 'physics-i-lab': 1 });
    expect(options.every((option) => option.length === 2 && option[0].slice(0, 8) === option[1].slice(0, 8))).toBe(true);
  });

  it('fills the schedule with preferred courses first, then ICS, then other requirements', () => {
    const list = [
      rec('MATH 307', 'Requirements', 'MW 9:00 AM - 10:00 AM'),
      rec('ICS 321', 'ICS', 'MW 9:00 AM - 10:00 AM'),
      rec('ICS 355', 'ICS', 'TR 9:00 AM - 10:00 AM'),
    ];
    expect(codesOf(list, [], 3)[0]).toEqual(['ICS 321']);
    expect(codesOf(list, ['MATH 307'], 6)[0]).toEqual(['ICS 355', 'MATH 307']);
  });

  it('does not put a course in the same schedule as one of its own prerequisites', () => {
    const list = [
      rec('PHYS 151', 'Requirements', 'MW 9:00 AM - 10:00 AM'),
      rec('PHYS 152', 'Requirements', 'MW 11:00 AM - 12:00 PM', { prerequisiteCourses: [{ code: 'PHYS 151', recorded: false, grade: null }] }),
    ];
    const options = codesOf(list, [], 6);
    expect(options).not.toContainEqual(['PHYS 151', 'PHYS 152']);
    expect(options).toContainEqual(['PHYS 151']);
  });
});
