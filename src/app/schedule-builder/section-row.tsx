import type { CSSProperties, ReactNode } from 'react';
import builderStyles from './schedule-builder.module.css';

// One compact selected-section row. Clicking it opens a details panel to its left (shared by both builders).
export default function SectionRow({ code, title, heading, time, credits, color, open, onToggle, actions, leaving, children }: {
  code: string;
  title: string;
  heading: string;
  time?: string;
  credits: string;
  color?: CSSProperties;
  open: boolean;
  onToggle: () => void;
  actions?: ReactNode;
  leaving?: boolean; // plays the fade-out before the row is removed
  children: ReactNode;
}) {
  return (
    <li className={builderStyles.sectionItem} style={color} data-leaving={leaving || undefined}>
      <button type="button" className={builderStyles.sectionRow} aria-expanded={open} onClick={onToggle}>
        <span className={builderStyles.sectionDot} aria-hidden="true" />
        <span className={builderStyles.sectionMain}><strong>{code}</strong> · {title}</span>
        <span className={builderStyles.sectionTime}>{time}</span>
        <span className={builderStyles.sectionCredits}>{credits} cr</span>
      </button>
      {actions && <span className={builderStyles.sectionActions}>{actions}</span>}
      {open && <div className={builderStyles.sectionPanel} role="dialog" aria-label={`${code} section details`}
        onKeyDown={(event) => { if (event.key === 'Escape') onToggle(); }}>
        <div className={builderStyles.sectionPanelHeader}>
          <strong>{heading}</strong>
          <button type="button" className="btn-close" aria-label="Close section details" onClick={onToggle} />
        </div>
        <p className={builderStyles.sectionPanelTitle}>{title}</p>
        {children}
      </div>}
    </li>
  );
}
