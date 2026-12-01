'use client';

import { useState } from 'react';
import { Button, Form } from 'react-bootstrap';
import { updateMyProfile } from '@/lib/db/profile';
import styles from './onboarding.module.css';

type MajorOption = { key: string; label: string };
type Props = { initialName: string; majors: MajorOption[]; terms: string[] };

const OnboardingForm = ({ initialName, majors, terms }: Props) => {
  const [name, setName] = useState(initialName);
  const [major, setMajor] = useState(''); // holds the pathway KEY, e.g. "ba-ics"
  const [expectedGrad, setExpectedGrad] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    // updateMyProfile accepts empty values, so the form has to require all three itself
    if (!name.trim() || !major || !expectedGrad) {
      setError('Please enter your name and choose your major and expected graduation term.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateMyProfile({ name, major, expectedGrad }); // major is the key, not the label
      window.location.assign('/');
    } catch {
      setError('Something went wrong saving your info. Please try again.');
      setSaving(false);
    }
  };

  return (
    <Form onSubmit={handleSubmit}>
      <Form.Group controlId="onboardingName" className="mb-3">
        <Form.Label>Name</Form.Label>
        <Form.Control
          type="text"
          placeholder="Your name"
          maxLength={100}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Form.Group>

      <Form.Group controlId="onboardingMajor" className="mb-3">
        <Form.Label>Major</Form.Label>
        <Form.Select value={major} onChange={(e) => setMajor(e.target.value)}>
          <option value="" disabled>Choose your major</option>
          {majors.map((m) => (
            <option key={m.key} value={m.key}>{m.label}</option>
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