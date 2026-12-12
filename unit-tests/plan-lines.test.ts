import { describe, expect, it } from 'vitest';
import { completedPlanLines, getSamplePlan } from '../src/lib/schedule-plan';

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
