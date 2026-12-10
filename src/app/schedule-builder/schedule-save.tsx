'use client';

import Link from 'next/link';
import { Spinner } from 'react-bootstrap';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { readPrerequisiteDraft, type PrerequisiteConfirmation, type PrerequisiteDraft } from '@/lib/schedule-prerequisite-confirmations';
import { getSuggestedScheduleName, saveSchedule } from '../my-schedules/actions';

export default function ScheduleSave({ term, crns, confirmations = [], prerequisiteDraft, disabled, buttonRef, onSaved, reveal = 'below' }: {
  term: string;
  crns: string[];
  confirmations?: PrerequisiteConfirmation[];
  prerequisiteDraft?: PrerequisiteDraft;
  disabled: boolean;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onSaved: () => void;
  reveal?: 'below' | 'beside';
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [suggestion, setSuggestion] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof saveSchedule>> | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const doneButton = useRef<HTMLButtonElement>(null);
  const showPanel = editing || outcome !== null;

  const focusName = useCallback(() => {
    field.current?.focus({ preventScroll: true });
    if (reveal === 'beside') return;
    field.current?.scrollIntoView({
      block: 'center',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }, [reveal]);

  useEffect(() => {
    if (!editing) return;
    focusName();
    let active = true;
    getSuggestedScheduleName().then((value) => {
      if (active) setSuggestion(value ?? '');
    }).catch(() => {
      if (active) setError('Could not load the suggested name. Leave it blank for automatic numbering.');
    });
    return () => { active = false; };
  }, [editing, focusName]);

  useEffect(() => {
    if (reveal === 'beside' && outcome) doneButton.current?.focus({ preventScroll: true });
  }, [outcome, reveal]);

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (pending || disabled) return;
    setPending(true);
    setError('');
    try {
      const inherited = prerequisiteDraft ? readPrerequisiteDraft(prerequisiteDraft) : [];
      const selectedConfirmations = [...confirmations, ...inherited].filter((entry) => entry && crns.includes(entry.crn));
      const [saved] = await Promise.all([
        saveSchedule(name.trim(), term, crns, selectedConfirmations),
        new Promise<void>((resolve) => window.setTimeout(resolve, 750)),
      ]);
      if ('error' in saved) {
        setError(saved.error);
      } else {
        setOutcome(saved);
        setEditing(false);
        onSaved();
      }
    } catch {
      setError('Could not save this schedule. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-label="Save schedule" data-save-layout={reveal}>
      <div className="text-end">
        <button type="button" ref={buttonRef} aria-expanded={reveal === 'beside' ? showPanel : editing} disabled={disabled || pending} className="btn btn-success rounded-pill px-4"
          onClick={() => {
            if (editing) { focusName(); return; }
            setName('');
            setSuggestion('');
            setOutcome(null);
            setError('');
            setEditing(true);
          }}>
          Save Schedule
        </button>
      </div>
      {showPanel && (
        <div data-save-panel>
          {editing && (
            <form onSubmit={confirm} className={reveal === 'below' ? 'mt-2' : undefined}>
              <label htmlFor="schedule-name" className="form-label">Schedule name (optional)</label>
              <div className="d-flex flex-wrap gap-2">
                <input ref={field} id="schedule-name" className="form-control" maxLength={80} value={name}
                  placeholder={suggestion} disabled={pending} onChange={(event) => setName(event.target.value)} />
                <button className="btn btn-success" type="submit" disabled={pending}>
                  {pending ? (
                    <span role="status" className="d-inline-flex align-items-center gap-2">
                      <Spinner animation="border" size="sm" aria-hidden="true" />
                      Saving…
                    </span>
                  ) : 'Confirm Save'}
                </button>
                <button className="btn btn-outline-secondary" type="button" disabled={pending}
                  onClick={() => { setEditing(false); buttonRef.current?.focus(); }}>Cancel</button>
              </div>
              {error && <p className="text-danger mt-2" role="alert">{error}</p>}
            </form>
          )}
          {outcome && !('error' in outcome) && (
            <div className={reveal === 'below' ? 'mt-2' : undefined}>
              {'duplicateId' in outcome ? (
                <p role="alert" className="text-danger">{outcome.message}. Saved as “<strong><Link className="link-danger" href={`/my-schedules?schedule=${outcome.duplicateId}`}>{outcome.name}</Link></strong>” in {outcome.inHistory ? 'Past schedules' : 'My Schedules'}.</p>
              ) : (
                <p role="status"><strong>Saved successfully!</strong> “<strong><Link href={`/my-schedules?schedule=${outcome.id}`}>{outcome.name}</Link></strong>” was added to My Schedules.</p>
              )}
              {reveal === 'beside' && (
                <button type="button" ref={doneButton} className="btn btn-outline-secondary btn-sm mt-2"
                  onClick={() => { setOutcome(null); buttonRef.current?.focus(); }}>Done</button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
