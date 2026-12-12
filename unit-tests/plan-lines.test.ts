import { describe, expect, it } from 'vitest';
import { completedPlanLines, getSamplePlan, neededDesignations } from '../src/lib/schedule-plan';

describe('completedPlanLines', () => {
  const plan = getSamplePlan();

  it('marks language lines done for a completed language course and the levels below it', () => {
    const covered = completedPlanLines(plan, { HSL: ['FIL 201'] });
    expect(covered.get('2:fall:4')).toBe('FIL 201'); // Hawaiian or Second Language 101
    expect(covered.get('2:spring:4')).toBe('FIL 201'); // 102
    expect(covered.get('3:fall:4')).toBe('FIL 201'); // 201
    expect(covered.has('3:spring:4')).toBe(false); // 202
  });

  it('uses each designation course for one plan line only', () => {
    const covered = completedPlanLines(plan, { FGA: ['ANTH 151'] });
    expect([...covered.values()]).toEqual(['ANTH 151']);
    expect(covered.get('1:fall:3')).toBe('ANTH 151');
  });
});

describe('300-level DA/DH/DL lines and needed designations', () => {
  const plan = getSamplePlan();

  it('only a 300+ DA/DH/DL course covers the 300-level line', () => {
    const lower = { DH: ['ENG 215', 'ENG 216', 'ENG 217'] };
    expect(completedPlanLines(plan, lower).has('3:spring:2')).toBe(false);
    expect(completedPlanLines(plan, { DH: [...lower.DH, 'ENG 315'] }).get('3:spring:2')).toBe('ENG 315');
  });

  it('stops asking for a designation once a completed course covers it', () => {
    expect(neededDesignations(plan, 3, {}, false, 'spring').has('DB')).toBe(true);
    expect(neededDesignations(plan, 3, { DB: ['BIOL 101'] }, false, 'spring').has('DB')).toBe(false);
    expect(neededDesignations(plan, 3, { DH: ['ENG 215', 'ENG 216'] }, false, 'spring').get('DA')).toBe(300);
  });

  it('carries earlier years over and ignores later ones', () => {
    expect(neededDesignations(plan, 3, {}, false, 'fall').has('DS')).toBe(true);
    expect(neededDesignations(plan, 1, {}, false, 'spring').has('DB')).toBe(false);
  });
});
