'use client';

import { useState } from 'react';
import { Button, Form, Accordion } from 'react-bootstrap';
import { addMyCompletedCourse, removeMyCompletedCourse } from '@/lib/db/completed-courses';
import styles from './profile.module.css';

type IcsCourse = { code: string; title: string };
type Props = {
  icsCourses: IcsCourse[];    // from getIcsCoursesForChecklist()
  initialCompleted: string[]; // courseCode values from getMyCompletedCourses()
};

const LEVELS = [100, 200, 300, 400];

// "ICS 311" -> 300, "ICS 110P" -> 100. The grouping happens here because the data has no level field.
const levelOf = (code: string): number =>
  Math.floor(parseInt(code.split(' ')[1] ?? '', 10) / 100) * 100;

const withChange = (set: Set<string>, code: string, add: boolean): Set<string> => {
  const next = new Set(set);
  if (add) next.add(code);
  else next.delete(code);
  return next;
};

const CompletedCourses = ({ icsCourses, initialCompleted }: Props) => {
  const [done, setDone] = useState<Set<string>>(new Set(initialCompleted));
  const [pending, setPending] = useState<Set<string>>(new Set()); // codes currently saving
  const [error, setError] = useState('');
  const [newCode, setNewCode] = useState('');
  const [adding, setAdding] = useState(false);

  // ticks or unticks one course: the screen updates first, then it saves, and undoes the change if the save fails
  const toggle = async (code: string, checked: boolean) => {
    setError('');
    setPending((prev) => withChange(prev, code, true));
    setDone((prev) => withChange(prev, code, checked));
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
      setDone((prev) => withChange(prev, code, !checked)); // undo the tick
      setError(`Couldn't save ${code}. Please try again.`);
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
        setDone((prev) => withChange(prev, result.courseCode, true));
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

  const icsCodes = new Set(icsCourses.map((c) => c.code));
  // anything completed that isn't in the ICS list (MATH, ECE, ...) shows under "Other courses"
  const otherCourses = [...done].filter((code) => !icsCodes.has(code)).sort();

  return (
    <div>
      {error && <div className={styles.error}>{error}</div>}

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
                      <Form.Check
                        key={c.code}
                        type="checkbox"
                        id={`course-${c.code}`}
                        label={`${c.code} · ${c.title}`}
                        checked={done.has(c.code)}
                        disabled={pending.has(c.code)}
                        onChange={(e) => toggle(c.code, e.target.checked)}
                      />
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
              <span>{code}</span>
              <button
                type="button"
                className={styles.removeButton}
                disabled={pending.has(code)}
                onClick={() => toggle(code, false)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default CompletedCourses;
