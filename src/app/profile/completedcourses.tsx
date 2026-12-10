'use client';

import { useState } from 'react';
import { Button, Form, Accordion } from 'react-bootstrap';
import { addMyCompletedCourse, removeMyCompletedCourse, setMyCourseGrade } from '@/lib/db/completed-courses';
import { GRADE_OPTIONS, formatTerm } from '@/lib/transcript'; // same grade list as the transcript import; "fall-2025" -> "Fall 2025"
import styles from './profile.module.css';

type IcsCourse = { code: string; title: string };
// one saved row, straight from getMyCompletedCourses()
type CompletedRow = { courseCode: string; grade: string | null; term: string | null; source: string | null };
type SavedInfo = Omit<CompletedRow, 'courseCode'>; // everything but the code, which is the Map key
type Props = {
  icsCourses: IcsCourse[];         // from getIcsCoursesForChecklist()
  initialCompleted: CompletedRow[]; // from getMyCompletedCourses()
};

const LEVELS = [100, 200, 300, 400];

// what a freshly ticked/added course looks like (matches addMyCompletedCourse's create)
const MANUAL: SavedInfo = { grade: null, term: null, source: 'manual' };

// "ICS 311" -> 300, "ICS 110P" -> 100. The grouping happens here because the data has no level field.
const levelOf = (code: string): number =>
  Math.floor(parseInt(code.split(' ')[1] ?? '', 10) / 100) * 100;

const withChange = (set: Set<string>, code: string, add: boolean): Set<string> => {
  const next = new Set(set);
  if (add) next.add(code);
  else next.delete(code);
  return next;
};

const toMap = (rows: CompletedRow[]) =>
  new Map<string, SavedInfo>(rows.map(({ courseCode, ...info }) => [courseCode, info]));

const CompletedCourses = ({ icsCourses, initialCompleted }: Props) => {
  const [done, setDone] = useState<Map<string, SavedInfo>>(() => toMap(initialCompleted)); // courseCode -> grade/term/source
  const [pending, setPending] = useState<Set<string>>(new Set()); // codes currently saving
  const [error, setError] = useState('');
  const [newCode, setNewCode] = useState('');
  const [adding, setAdding] = useState(false);

  // ticks or unticks one course: the screen updates first, then it saves, and undoes the change if the save fails
  const toggle = async (code: string, checked: boolean) => {
    const previous = done.get(code);

    // unticking deletes the whole row, grade and term included, so ask first when there's something to lose
    if (!checked && previous && (previous.grade || previous.source === 'transcript')) {
      const lost = previous.grade
        ? `Its saved grade (${previous.grade}) will be deleted too.`
        : 'Its transcript info will be deleted too.';
      if (!window.confirm(`Remove ${code}? ${lost}`)) return;
    }

    setError('');
    setPending((prev) => withChange(prev, code, true));
    setDone((prev) => {
      const next = new Map(prev);
      if (checked) {
        if (!next.has(code)) next.set(code, MANUAL); // already there: keep its grade (ticking never wipes a grade)
      } else {
        next.delete(code);
      }
      return next;
    });
    try {
      if (checked) {
        // returns { ok: true, courseCode } or { ok: false, error }; safe to call twice for the same course
        const result = await addMyCompletedCourse(code);
        if (!result.ok) throw new Error(result.error);
      } else {
        // returns nothing; safe even if the course wasn't saved
        await removeMyCompletedCourse(code);
      }
    } catch {
      // undo: put back exactly what was there before (or nothing)
      setDone((prev) => {
        const next = new Map(prev);
        if (previous) next.set(code, previous);
        else next.delete(code);
        return next;
      });
      setError(`Couldn't save ${code}. Please try again.`);
    } finally {
      setPending((prev) => withChange(prev, code, false));
    }
  };

  // saves a grade as soon as it's picked ('' = no grade). Only the grade changes; term and source stay as they are
  const changeGrade = async (code: string, grade: string) => {
    const previous = done.get(code);
    if (!previous) return;

    const setGrade = (value: string | null) =>
      setDone((prev) => {
        const current = prev.get(code);
        if (!current) return prev; // removed in the meantime: nothing to update
        const next = new Map(prev);
        next.set(code, { ...current, grade: value });
        return next;
      });

    setError('');
    setPending((prev) => withChange(prev, code, true));
    setGrade(grade || null);
    try {
      const result = await setMyCourseGrade(code, grade);
      if (!result.ok) throw new Error(result.error);
    } catch {
      setGrade(previous.grade); // undo the pick
      setError(`Couldn't save the grade for ${code}. Please try again.`);
    } finally {
      setPending((prev) => withChange(prev, code, false));
    }
  };

  // add a non-ICS course by code, e.g. MATH 241
  const handleAdd = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newCode.trim()) return;
    setError('');
    setAdding(true);
    try {
      // cleans the code ("math241" -> "MATH 241") and returns { ok: false, error } if it isn't a course code
      const result = await addMyCompletedCourse(newCode);
      if (result.ok) {
        setDone((prev) => {
          if (prev.has(result.courseCode)) return prev; // already there: keep its grade
          const next = new Map(prev);
          next.set(result.courseCode, MANUAL);
          return next;
        });
        setNewCode('');
      } else {
        setError(result.error);
      }
    } catch {
      setError("Couldn't save that course. Please try again.");
    } finally {
      setAdding(false);
    }
  };

  // the grade dropdown shown next to a completed course
  const gradeSelect = (code: string) => (
    <Form.Select
      size="sm"
      className={styles.gradeSelect}
      aria-label={`Grade for ${code}`}
      value={done.get(code)?.grade ?? ''}
      disabled={pending.has(code)}
      onChange={(e) => changeGrade(code, e.target.value)}
    >
      <option value="">No grade</option>
      {GRADE_OPTIONS.map((g) => (
        <option key={g} value={g}>{g}</option>
      ))}
    </Form.Select>
  );

  // " · A · Fall 2025" for courses imported from a transcript; nothing for manual ticks
  const importedDetail = (code: string) => {
    const info = done.get(code);
    if (info?.source !== 'transcript') return null;
    const parts = [info.grade, formatTerm(info.term)].filter(Boolean);
    return parts.length > 0 ? <span className={styles.importedDetail}> · {parts.join(' · ')}</span> : null;
  };

  const icsCodes = new Set(icsCourses.map((c) => c.code));
  // anything completed that isn't in the ICS list (MATH, ECE, ...) shows under "Other courses"
  const otherCourses = [...done.keys()].filter((code) => !icsCodes.has(code)).sort();

  return (
    <div>
      {error && <div className={styles.error}>{error}</div>}

      <p className={styles.muted}>
        Pick the grade you earned for each course so prerequisite checks work. CR counts as completed but
        doesn&apos;t meet &quot;C or better&quot; prerequisites.
      </p>

      {icsCourses.length === 0 ? (
        <p className={styles.muted}>No ICS courses are loaded yet.</p>
      ) : (
        <Accordion className={styles.accordion}>
          {LEVELS.map((level) => {
            const courses = icsCourses.filter((c) => levelOf(c.code) === level);
            if (courses.length === 0) return null;
            return (
              <Accordion.Item eventKey={String(level)} key={level}>
                <Accordion.Header>
                  <span className={styles.levelTitle}>{level}-Level</span>
                </Accordion.Header>
                <Accordion.Body>
                  <div className={styles.courseGrid}>
                    {courses.map((c) => (
                      <div key={c.code} className={styles.courseRow}>
                        <Form.Check
                          type="checkbox"
                          id={`course-${c.code}`}
                          className={styles.courseCheck}
                          label={<>{c.code} · {c.title}{importedDetail(c.code)}</>}
                          checked={done.has(c.code)}
                          disabled={pending.has(c.code)}
                          onChange={(e) => toggle(c.code, e.target.checked)}
                        />
                        {done.has(c.code) && gradeSelect(c.code)}
                      </div>
                    ))}
                  </div>
                </Accordion.Body>
              </Accordion.Item>
            );
          })}
        </Accordion>
      )}

      <h3 className={styles.levelTitle}>Other courses (like MATH prerequisites)</h3>
      <Form onSubmit={handleAdd} className={styles.addRow}>
        <Form.Control
          type="text"
          placeholder="Course code, e.g. MATH 241"
          aria-label="Course code"
          value={newCode}
          onChange={(e) => setNewCode(e.target.value)}
        />
        <Button type="submit" className="signin-submit" disabled={adding || !newCode.trim()}>
          {adding ? 'Adding...' : 'Add'}
        </Button>
      </Form>

      {otherCourses.length > 0 && (
        <ul className={styles.otherList}>
          {otherCourses.map((code) => (
            <li key={code} className={styles.otherItem}>
              <span>{code}{importedDetail(code)}</span>
              <div className={styles.otherActions}>
                {gradeSelect(code)}
                <button
                  type="button"
                  className={styles.removeButton}
                  disabled={pending.has(code)}
                  onClick={() => toggle(code, false)}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default CompletedCourses;
