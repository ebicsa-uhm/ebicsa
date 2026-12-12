import type { ReactNode } from 'react';
import type { RequirementProgress } from '@/lib/multi-course-requirements';
import builderStyles from './schedule-builder.module.css';

function summary({ key, needed, counted, unknown }: RequirementProgress) {
  const unit = key === 'FG' ? 'groups' : 'courses';
  const remaining = Math.max(0, needed - counted.length);
  return { unit, remaining, unknown, partial: unknown.length > 0 };
}

// A requirement that takes several courses (5 WI, 2 FG groups). Hover or focus shows what has counted and what's left.
export default function RequirementHover({ requirement, id, children }: { requirement: RequirementProgress; id: string; children: ReactNode }) {
  const { counted, needed, label, key } = requirement;
  const { unit, remaining, unknown, partial } = summary(requirement);
  return (
    <span className={builderStyles.requirementHover}>
      <span tabIndex={0} aria-describedby={id} className={builderStyles.requirementTrigger}>{children}</span>
      <span id={id} role="tooltip" className={builderStyles.requirementTip}>
        <strong>{label}: {needed} {unit} needed{key === 'FG' ? ' (two of FGA, FGB, FGC)' : ' (at least 2 at the 300 level or above)'}</strong>
        <span className="d-block">{counted.length} of {needed} counted so far{partial ? ' (at least)' : ''}.</span>
        <span className="d-block">Counted: {counted.length
          ? counted.map(({ code, tag }) => (key === 'FG' ? `${code} (${tag})` : code)).join(', ') : 'none yet'}.</span>
        <span className="d-block">Remaining: {partial && remaining > 0 ? 'can’t be confirmed' : remaining}.</span>
        {partial && <span className="d-block small">
          Designation data isn’t available for {unknown.length} completed {unknown.length === 1 ? 'course' : 'courses'}
          {' '}({unknown.slice(0, 4).join(', ')}{unknown.length > 4 ? ', …' : ''}), so some may count too.
          The transcript import doesn’t record designations yet. Check STAR.
        </span>}
      </span>
    </span>
  );
}
