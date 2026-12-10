import type { CSSProperties } from 'react';
import type { SchedulePlanYear } from '@/lib/schedule-builder';

export function schedulePlanYearLabel(year: SchedulePlanYear) {
  return year === 'graduate' ? 'Graduate' : `Year ${year}`;
}

const courseColors = [
  ['#d9ecdf', '#08753b'], ['#d9e8f8', '#2568ad'], ['#f6e8cd', '#a86e17'],
  ['#e6def2', '#7856a7'], ['#f5dfe6', '#992c55'],
];

export function scheduleCourseColor(index: number) {
  const [fill, edge] = courseColors[index % courseColors.length];
  return { '--course-fill': fill, '--course-edge': edge } as CSSProperties;
}

export function formatScheduleTime(minutes: number) {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}
