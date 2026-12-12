'use client';

import { useEffect, useId, useRef } from 'react';
import { CheckLg, ClockFill, InfoCircle } from 'react-bootstrap-icons';
import type { RequirementProgress } from '@/lib/multi-course-requirements';
import RequirementHover from './requirement-hover';
import { schedulePlanYears, type SchedulePlanYear } from '@/lib/schedule-builder';
import { completedPlanLines, samplePlanCourseCode, type SamplePlan } from '@/lib/schedule-plan';
import { schedulePlanYearLabel } from './schedule-presentation';
import styles from './manual/manual-builder.module.css';
import builderStyles from './schedule-builder.module.css';

export default function PlanYearPicker({
  year, samplePlan, planSource, completedPlanCourses, inProgressPlanCourses = [], requirements = [], designations = {}, scheduledDesignations = {}, open, disabled, onYearChange, onOpenChange,
}: {
  year: SchedulePlanYear;
  samplePlan: SamplePlan;
  completedPlanCourses: string[];
  /** Designation -> courses in the schedule being shown, so the plan can show what it would cover. */
  scheduledDesignations?: Record<string, string[]>;
  inProgressPlanCourses?: string[];
  requirements?: RequirementProgress[];
  designations?: Record<string, string[]>;
  planSource: string;
  open: boolean;
  disabled?: boolean;
  onYearChange: (year: SchedulePlanYear) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const panel = useId();
  const title = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const sample = year === 'graduate' ? null : samplePlan[year];
  const completed = new Set(completedPlanCourses);
  const inProgress = new Set(inProgressPlanCourses);
  const fg = requirements.find(({ key }) => key === 'FG');
  const coveredLines = completedPlanLines(samplePlan, designations);
  const withSchedule: Record<string, string[]> = { ...designations };
  for (const [tag, codes] of Object.entries(scheduledDesignations)) withSchedule[tag] = [...new Set([...(designations[tag] ?? []), ...codes])];
  const scheduledLines = completedPlanLines(samplePlan, withSchedule);
  // Scheduled courses that would add to a multi-course requirement (not already counted).
  const addedBy = (requirement: RequirementProgress) => {
    const counted = new Set(requirement.counted.map(({ code }) => code));
    const tags = requirement.key === 'FG' ? ['FGA', 'FGB', 'FGC'] : ['WI'];
    const courses = new Set(tags.flatMap((tag) => scheduledDesignations[tag] ?? []).filter((code) => !counted.has(code)));
    return requirement.key === 'FG' ? Math.min(courses.size, Math.max(0, requirement.needed - requirement.counted.length)) : courses.size;
  };

  useEffect(() => {
    if (open) closeButton.current?.focus({ preventScroll: true });
  }, [open]);

  function close() {
    onOpenChange(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div onKeyDown={(event) => {
      if (!open || event.key !== 'Escape') return;
      event.preventDefault();
      close();
    }}>
      <div className={builderStyles.yearPicker}>
        <label>Plan year
          <select className="form-select" value={year} disabled={disabled}
            onChange={(event) => {
              const selectedYear = schedulePlanYears.find((option) => String(option) === event.target.value);
              if (selectedYear) onYearChange(selectedYear);
            }}>
            {schedulePlanYears.map((option) => <option key={option} value={option}>{schedulePlanYearLabel(option)}</option>)}
          </select>
        </label>
        <button type="button" ref={trigger} className={builderStyles.infoButton}
          aria-label={open ? 'Hide year plan' : 'View year plan'} title={open ? 'Hide year plan' : 'View year plan'}
          aria-expanded={open} aria-controls={open ? panel : undefined}
          onClick={() => open ? close() : onOpenChange(true)}>
          <InfoCircle size={19} aria-hidden="true" />
        </button>
      </div>
      {open && <section id={panel} className={`${styles.sectionDrawer} ${builderStyles.yearPlan}`} aria-labelledby={title}>
        <div className={styles.drawerHeader}>
          <div>
            <h3 id={title}>{sample ? `${schedulePlanYearLabel(year)} sample plan` : 'Graduate course planning'}</h3>
            {sample && <a className="small" href={planSource}>Plan source</a>}
          </div>
          <button type="button" className="btn-close" ref={closeButton} aria-label="Close year plan" onClick={close} />
        </div>
        {sample ? <div className={builderStyles.semesters}>
          {(['fall', 'spring'] as const).map((semester) => (
            <div key={semester}>
              <h4>{semester === 'fall' ? 'Fall' : 'Spring'}</h4>
              <ul>
                {sample[semester].map((line, lineIndex) => {
                  const coveredBy = coveredLines.get(`${year}:${semester}:${lineIndex}`);
                  const scheduledBy = coveredBy ? undefined : scheduledLines.get(`${year}:${semester}:${lineIndex}`);
                  const text = scheduledBy ? (
                    <span className={builderStyles.scheduledPlanLine} title={`In this schedule: ${scheduledBy}`}>
                      <ClockFill aria-hidden="true" /> {line}<span className="visually-hidden"> (in this schedule with {scheduledBy})</span>
                    </span>
                  ) : coveredBy ? (
                    <span className={builderStyles.coveredPlanLine} title={`Completed: ${coveredBy}`}>
                      <CheckLg aria-hidden="true" /> {line}<span className="visually-hidden"> (completed with {coveredBy})</span>
                    </span>
                  ) : line;
                  return <li key={line}>
                  {line.includes('(FG)') && fg ? <RequirementHover requirement={fg} id={`${panel}-${semester}-fg`}>{text}</RequirementHover> : coveredBy || scheduledBy ? text : line.split(samplePlanCourseCode).map((part, index) => completed.has(part) ? (
                    <span key={index} className={builderStyles.completedPlanCourse} title="Completed in My Profile">
                      <CheckLg aria-hidden="true" /> {part}<span className="visually-hidden"> (completed)</span>
                    </span>
                  ) : inProgress.has(part) ? (
                    <span key={index} className={builderStyles.inProgressPlanCourse} title="In your schedule">
                      <ClockFill aria-hidden="true" /> {part}<span className="visually-hidden"> (in your schedule)</span>
                    </span>
                  ) : part)}
                </li>;
                })}
              </ul>
            </div>
          ))}
        </div> : <p>Use the ICS tab to browse graduate courses published for this term. Check STAR for standing and consent requirements.</p>}
        {sample && requirements.length > 0 && <ul className={builderStyles.requirementList} aria-label="Requirements that take several courses">
          {requirements.map((requirement) => {
            const done = requirement.counted.length >= requirement.needed;
            const added = done ? 0 : addedBy(requirement);
            return <li key={requirement.key} data-progress={done ? 'done' : added > 0 ? 'scheduled' : undefined}>
              <RequirementHover requirement={requirement} id={`${panel}-${requirement.key}`}>
                {done && <CheckLg aria-hidden="true" />}{added > 0 && <ClockFill aria-hidden="true" />} {requirement.label} {requirement.counted.length}/{requirement.needed}{requirement.unknown.length > 0 && '*'}
                {added > 0 && ` (+${added} in this schedule)`}
              </RequirementHover>
            </li>;
          })}
        </ul>}
      </section>}
    </div>
  );
}
