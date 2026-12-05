'use client';

import { useState } from 'react';
import { Button, Form } from 'react-bootstrap';
import styles from './profile.module.css';
import { updateMyProfile } from '@/lib/db/profile';

type MajorOption = { key: string; label: string };
type Props = {
  initialName: string;
  initialMajor: string; // a pathway key like "ba-ics", or '' if none
  initialExpectedGrad: string;
  majors: MajorOption[];
  terms: string[];
};

const resolveMajorKey = (rawMajor: string, majors: MajorOption[]): string => {
  const normalized = rawMajor.trim().toLowerCase();
  if (!normalized) return '';
  return (
    majors.find(
      (m) => m.key.toLowerCase() === normalized || m.label.toLowerCase() === normalized,
    )?.key ?? ''
  );
};

const ProfileForm = ({ initialName, initialMajor, initialExpectedGrad, majors, terms }: Props) => {
  const resolvedMajor = resolveMajorKey(initialMajor, majors);
  const resolvedGrad = initialExpectedGrad.trim();

  // what's currently saved; updated after each successful save
  const [saved, setSaved] = useState({
    name: initialName,
    major: resolvedMajor,
    expectedGrad: resolvedGrad,
  });

  // what's currently in the boxes
  const [name, setName] = useState(initialName);
  const [major, setMajor] = useState(resolvedMajor);
  const [expectedGrad, setExpectedGrad] = useState(resolvedGrad);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // which fields differ from the saved values
  const nameChanged = name.trim() !== saved.name.trim();
  const majorChanged = major !== saved.major;
  const gradChanged = expectedGrad !== saved.expectedGrad;
  const hasChanges = nameChanged || majorChanged || gradChanged;

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (!hasChanges) {
      setMessage('No changes to save.');
      return;
    }

    // only check the fields that changed
    if (nameChanged && !name.trim()) {
      setError('Name cannot be empty.');
      return;
    }
    if (majorChanged && !major) {
      setError('Please choose your major.');
      return;
    }
    if (gradChanged && !expectedGrad) {
      setError('Please choose your expected graduation term.');
      return;
    }

    // changed fields get the new value, unchanged fields keep the saved value
    const payload = {
      name: nameChanged ? name.trim() : saved.name,
      major: majorChanged ? major : saved.major,
      expectedGrad: gradChanged ? expectedGrad : saved.expectedGrad,
    };

    setSaving(true);
    try {
      await updateMyProfile(payload);
      setSaved(payload);
      setName(payload.name);
      const changedLabels = [
        nameChanged && 'name',
        majorChanged && 'major',
        gradChanged && 'expected graduation term',
      ].filter(Boolean);
      setMessage(`Saved ${changedLabels.join(', ')}!`);
    } catch {
      setError('Something went wrong saving your info. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Form onSubmit={handleSubmit}>
      <Form.Group controlId="profileName" className="mb-3">
        <Form.Label>Name</Form.Label>
        <Form.Control
          type="text"
          placeholder="Your name"
          maxLength={100}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Form.Group>

      <Form.Group controlId="profileMajor" className="mb-3">
        <Form.Label>Major</Form.Label>
        <Form.Select value={major} onChange={(e) => setMajor(e.target.value)}>
          <option value="" disabled>Choose your major</option>
          {majors.map((m) => (
            <option key={m.key} value={m.key}>{m.label}</option>
          ))}
        </Form.Select>
      </Form.Group>

      <Form.Group controlId="profileGrad" className="mb-3">
        <Form.Label>Expected graduation term</Form.Label>
        <Form.Select value={expectedGrad} onChange={(e) => setExpectedGrad(e.target.value)}>
          <option value="" disabled>Choose a term</option>
          {terms.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </Form.Select>
      </Form.Group>

      {error && <div className={styles.error}>{error}</div>}
      {message && <div className={styles.saved}>{message}</div>}

      <Button type="submit" className="signin-submit mt-3" disabled={saving || !hasChanges}>
        {saving ? 'Saving...' : 'Save changes'}
      </Button>
    </Form>
  );
};

export default ProfileForm;