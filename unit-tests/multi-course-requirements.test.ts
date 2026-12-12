import { describe, expect, it } from 'vitest';
import type { IcsCourse } from '../src/data/icsCourses';
import { multiCourseRequirementProgress } from '../src/lib/multi-course-requirements';

const row = (code: string, attrCodes?: string[]): IcsCourse => ({ code, title: code, credits: '3', crn: code, attrCodes });
const catalog = [row('ENG 100', ['WI']), row('HIST 151', ['FGA', 'WI']), row('ANTH 151', ['FGA']), row('GEO 102', ['FGB']), row('ICS 111', [])];
const done = (...codes: string[]) => codes.map((courseCode) => ({ courseCode, grade: 'B' }));
const get = (key: 'WI' | 'FG', ...codes: string[]) => multiCourseRequirementProgress(done(...codes), catalog).find((entry) => entry.key === key)!;

describe('multi-course requirement progress', () => {
  it('counts completed WI courses and lists the ones counted', () => {
    expect(get('WI', 'ENG 100', 'HIST 151', 'ICS 111').counted).toEqual([
      { code: 'ENG 100', tag: 'WI' }, { code: 'HIST 151', tag: 'WI' },
    ]);
  });

  it('counts FG by distinct group, not by course', () => {
    expect(get('FG', 'HIST 151', 'ANTH 151', 'GEO 102').counted).toEqual([
      { code: 'ANTH 151', tag: 'FGA' }, { code: 'GEO 102', tag: 'FGB' },
    ]);
  });

  it('reports completed courses with no designation data instead of assuming they count for nothing', () => {
    expect(get('WI', 'ENG 100', 'PHYS 151').unknown).toEqual(['PHYS 151']);
    expect(get('WI', 'ENG 100').unknown).toEqual([]);
  });

  it('ignores courses without credit', () => {
    const result = multiCourseRequirementProgress([{ courseCode: 'ENG 100', grade: 'F' }], catalog);
    expect(result[0].counted).toEqual([]);
  });
});
