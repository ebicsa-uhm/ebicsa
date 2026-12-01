'use client';

import { useState } from 'react';
import { Button, Form } from 'react-bootstrap';
import { updateMyProfile } from '@/lib/db/profile';
import styles from './onboarding.module.css';

type Props = { initialName: string; majors: string[]; terms: string[] };

const OnboardingForm = ({ initialName, majors, terms }: Props) => {
  const [major, setMajor] = useState('');
  const [expectedGrad, setExpectedGrad] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    // updateMyProfile accepts empty values, so the form has to require both itself
    if (!major || !expectedGrad) {
      setError('Please choose your major and expected graduation term.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      // sends all 3 fields every time; initialName keeps the existing name from being cleared
      await updateMyProfile({ name: initialName, major, expectedGrad });
      window.location.assign('/');
    } catch {
      setError('Something went wrong saving your info. Please try again.');
      setSaving(false);
    }
  };

  return (
    <Form onSubmit={handleSubmit}>
      <Form.Group controlId="onboardingMajor" className="mb-3">
        <Form.Label>Major</Form.Label>
        <Form.Select value={major} onChange={(e) => setMajor(e.target.value)}>
          <option value="" disabled>Choose your major</option>
          {majors.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </Form.Select>
      </Form.Group>

      <Form.Group controlId="onboardingGrad" className="mb-3">
        <Form.Label>Expected graduation term</Form.Label>
        <Form.Select value={expectedGrad} onChange={(e) => setExpectedGrad(e.target.value)}>
          <option value="" disabled>Choose a term</option>
          {terms.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </Form.Select>
      </Form.Group>

      {error && <div className={styles.error}>{error}</div>}

      <Button type="submit" className="signin-submit mt-4 w-100" disabled={saving}>
        {saving ? 'Saving...' : 'Continue'}
      </Button>
    </Form>
  );
};

export default OnboardingForm;