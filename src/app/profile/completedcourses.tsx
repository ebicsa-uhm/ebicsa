'use client';

import { useState } from 'react';
import { Form } from 'react-bootstrap';
import styles from './profile.module.css';

type IcsCourse = { code: string; title: string };
type Props = {
  icsCourses: IcsCourse[];     
  initialCompleted: string[];  
};

const LEVELS = [100, 200, 300, 400];

const levelOf = (code: string): number =>
  Math.floor(parseInt(code.split(' ')[1] ?? '', 10) / 100) * 100;

const CompletedCourses = ({ icsCourses, initialCompleted }: Props) => {
  const [done, setDone] = useState<Set<string>>(new Set(initialCompleted));
  const [error, setError] = useState('');

  const toggle = async (code: string, checked: boolean) => {
    setError('');
    const previous = done;
    const next = new Set(done);
    if (checked) next.add(code);
    else next.delete(code);
    setDone(next);
    try {

    } catch {
      setDone(previous); // undo the tick if the save failed
      setError(`Couldn't save ${code}. Please try again.`);
    }
  };

  return (
    <div>
      {error && <div className={styles.error}>{error}</div>}

      {icsCourses.length === 0 ? (
        <p className={styles.muted}>No ICS courses are loaded yet.</p>
      ) : (
        LEVELS.map((level) => {
          const courses = icsCourses.filter((c) => levelOf(c.code) === level);
          if (courses.length === 0) return null;
          return (
            <section key={level}>
              <h3 className={styles.levelTitle}>{level}-Level</h3>
              <div className={styles.courseGrid}>
                {courses.map((c) => (
                  <Form.Check
                    key={c.code}
                    type="checkbox"
                    id={`course-${c.code}`}
                    label={`${c.code} · ${c.title}`}
                    checked={done.has(c.code)}
                    onChange={(e) => toggle(c.code, e.target.checked)}
                  />
                ))}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
};

export default CompletedCourses;