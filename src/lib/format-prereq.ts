const MAX_PREREQ_LEN = 30;
const SEE_DESCRIPTION = 'See description';

export const capitalizeFirst = (s: string): string =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

/**
 * Display text for a course's prerequisites and description.
 *
 * The stored `prerequisites` field keeps the real requirement text (the chat
 * needs it for eligibility); this only controls what the UI renders:
 * - prereq of 30 chars or fewer: shown capitalized in the prereq column
 * - longer, or missing: the column shows "See description"
 * - either way, the prereq text is appended to the description when it
 *   isn't already there (Banner descriptions usually list it), so the
 *   expanded row still shows it when the prereq column is hidden below xl
 */
export function formatPrereqDisplay(course: {
  prerequisites?: string;
  description?: string;
}): { prereq: string; description: string } {
  const raw = course.prerequisites?.trim();
  const desc = course.description?.trim();
  const prereq = raw ? capitalizeFirst(raw) : null;
  const tooLong = prereq !== null && prereq.length > MAX_PREREQ_LEN;

  let description = desc ?? '';
  // Banner descriptions usually carry their own "Pre: …" clause, often worded
  // differently from the stored field — if one is there, don't add ours too.
  // Append for any length: the prereq column hides below the xl breakpoint,
  // so the expanded row is the only place a short prereq can appear.
  const descListsPrereq = desc ? /\bpre\s*:|prereq|prerequisite/i.test(desc) : false;
  if (prereq && !descListsPrereq) {
    description = `${description ? `${description}\n` : ''}Prerequisites: ${prereq}`;
  }

  return {
    prereq: tooLong || (!prereq && desc) ? SEE_DESCRIPTION : prereq ?? 'Unknown',
    description: description || 'No description available.',
  };
}
