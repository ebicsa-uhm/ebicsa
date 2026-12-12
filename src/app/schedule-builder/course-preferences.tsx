'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button, Modal } from 'react-bootstrap';
import type { IcsCourse } from '@/data/icsCourses';
import { coursePreferenceOptions, type CoursePreferences } from '@/lib/schedule-builder';

import styles from './schedule-builder.module.css';

function inputTime(minutes?: number) {
  if (minutes === undefined) return '';

  const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
  return `${hours}:${String(minutes % 60).padStart(2, '0')}`;
}

function readTime(value: FormDataEntryValue | null) {
  if (!value) return undefined;

  const [hours, minutes] = String(value).split(':').map(Number);
  return hours * 60 + minutes;
}

export default function CoursePreferencesModal({
  code, dataTerm, weekdays, preferences, sections, onClose, onApply,
}: {
  code: string;
  dataTerm: string;
  weekdays: string[];
  sections?: IcsCourse[];
  preferences?: CoursePreferences;
  onClose: () => void;
  onApply: (preferences?: CoursePreferences) => void;
}) {
  const [error, setError] = useState('');

  const options = coursePreferenceOptions(code, dataTerm, sections);
  const formats = [...options.keys()];
  const initialFormat = preferences?.format && options.has(preferences.format)
    ? preferences.format : formats.length === 1 ? formats[0] : '';
  const [format, setFormat] = useState(initialFormat);
  const availableDays = weekdays.filter((day) => format
    ? options.get(format)?.has(day)
    : formats.some((choice) => options.get(choice)?.has(day)));
  const [chosenDays, setChosenDays] = useState(() => {
    const initial = availableDays.filter((day) => preferences?.days?.includes(day));
    return initial.length || preferences?.days?.length === 0 ? initial : availableDays;
  });

  function apply(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();

  const values = new FormData(event.currentTarget);
  const start = readTime(values.get('start'));
  const end = readTime(values.get('end'));

  if (start === undefined || end === undefined || start >= end) {
    setError('Choose a start time and an end time after it.');
    return;
  }

  onApply({
    days: values.getAll('days').map(String),
    format: String(values.get('format') ?? ''),
    start,
    end,
  });
}

  return (
    <Modal show onHide={onClose} centered aria-labelledby="course-preferences-title" className={styles.popup}>
      <Modal.Header closeButton>
        <Modal.Title id="course-preferences-title">Edit {code} preferences</Modal.Title>
      </Modal.Header>

      <form onSubmit={apply}>
        <Modal.Body>
          <label className="form-label fw-semibold" htmlFor="course-format">Class format</label>
          <select
            id="course-format"
            name="format"
            className="form-select mb-3"
            value={format}
            disabled={!formats.length}
            onChange={(event) => {
              const next = event.target.value;
              setFormat(next);
              setChosenDays(weekdays.filter((day) => next
                ? options.get(next)?.has(day)
                : formats.some((choice) => options.get(choice)?.has(day))));
            }}
          >
            {!formats.length && <option value="">No open sections with meeting data</option>}
            {formats.length > 1 && <option value="">Any format</option>}
            {formats.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
          </select>

          <fieldset className="mb-3">
            <legend className="fs-6 fw-semibold">Available days</legend>
            <div className="d-flex flex-wrap gap-3">
              {availableDays.map((day) => (
                <label key={day}>
                  <input
                    className={`${styles.scheduleCheckbox} me-1`}
                    type="checkbox"
                    name="days"
                    value={day}
                    checked={chosenDays.includes(day)}
                    onChange={(event) => setChosenDays(event.target.checked
                      ? [...chosenDays, day] : chosenDays.filter((selected) => selected !== day))}
                  />
                  {day}
                </label>
              ))}
            </div>
          </fieldset>

          {formats.length > 0 && !availableDays.length && (
            <p className="text-muted">These sections have no scheduled meeting days.</p>
          )}

          <fieldset>
            <legend className="fs-6 fw-semibold">Time window</legend>
            <div className="d-flex flex-wrap gap-3">
              <label>
                Start time
                <input className="form-control" type="time" name="start" defaultValue={inputTime(preferences?.start)} />
              </label>
              <label>
                End time
                <input className="form-control" type="time" name="end" defaultValue={inputTime(preferences?.end)} />
              </label>
            </div>
          </fieldset>

          {error && <p className="text-danger mt-2 mb-0" role="alert">{error}</p>}
        </Modal.Body>

        <Modal.Footer>
          <Button type="button" variant="outline-secondary" onClick={() => onApply()}>
            Use default
          </Button>
          <Button type="submit" variant="success">Apply preferences</Button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}