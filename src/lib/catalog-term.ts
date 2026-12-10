/**
 * Banner term codes -> the labels used across the app (schedule builder,
 * saved schedules' plannedTerm, course browser header). Only terms the app
 * has been verified against are supported; anything else is rejected so a
 * refresh for an unknown term can't publish data under the wrong label.
 *
 *   202710 -> "Fall 2026"   (YYYY10 = Fall of the previous calendar year)
 *   202730 -> "Spring 2027" (YYYY30 = Spring of YYYY)
 */
const SEASONS: Record<string, { season: string; yearOffset: number }> = {
  '10': { season: 'Fall', yearOffset: -1 },
  '30': { season: 'Spring', yearOffset: 0 },
};

export class UnsupportedTermError extends Error {}

export function termLabel(code: string): string {
  const match = /^(\d{4})(\d{2})$/.exec(code);
  const season = match && SEASONS[match[2]];
  if (!match || !season) {
    throw new UnsupportedTermError(
      `Unsupported Banner term code "${code}". Supported: YYYY10 (Fall) and YYYY30 (Spring).`,
    );
  }
  return `${season.season} ${Number(match[1]) + season.yearOffset}`;
}

/** "Spring 2027" -> "spring-2027", the SavedSchedule.plannedTerm format. */
export const termKey = (label: string): string => label.toLowerCase().replace(' ', '-');
