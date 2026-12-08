 // one shared rule for cleaning up course codes, so the profile checklist (Issue 27) and the transcript import (Issue 38)
// always store codes the same way. NOT a 'use server' file: it's a plain helper that server code imports.

// cleans up and validates the code we're given: "math241", "MATH-241", " math 241 " -> "MATH 241" (the same format as Course.code).
// Returns null if it doesn't look like a course code at all
export const normalizeCourseCode = (input: string): string | null => {
  // ^ and $ = the WHOLE input must match (not just part of it), \s* = any amount of spaces, -? = optional dash
  const match = /^\s*([A-Za-z]{2,4})\s*-?\s*(\d{3}[A-Za-z]?)\s*$/.exec(input); // exec gives [fullMatch, group1, group2], or null
  if (!match) return null;                                       // "hello", "ICS", "12345" -> not a course code
  const [, subject, number] = match;                             // skip item 0 (the full match), name the two groups
  return `${subject.toUpperCase()} ${number.toUpperCase()}`;     // uppercase + exactly one space
};