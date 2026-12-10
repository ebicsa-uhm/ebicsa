'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Button, Modal } from 'react-bootstrap';
import { updateMyProfilePicture } from '@/lib/db/profile'; // server action: saves the picture to the database
import styles from './profile.module.css';

type Props = {
  initialPicture: string;
  presets: string[];
};

const ProfilePicture = ({ initialPicture, presets }: Props) => {
  const [picture, setPicture] = useState(initialPicture);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);              // true while the save is in flight, so clicks can't pile up
  const [error, setError] = useState<string | null>(null);

  // clicking a preset shows it right away, closes the picker, then saves it.
  // If the save fails, we put the old picture back so the screen never shows something that wasn't saved
  const choose = async (src: string) => {
    const previous = picture;
    setPicture(src);
    setShow(false);
    setError(null);
    setSaving(true);
    try {
      await updateMyProfilePicture(src);
    } catch {
      setPicture(previous);
      setError('Your profile picture couldn’t be saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {picture ? (
        <Image
          src={picture}
          alt="Your profile picture"
          width={140}
          height={140}
          className={styles.avatarImage}
          unoptimized
        />
      ) : (
        <div className={styles.avatarPlaceholder} aria-label="No profile picture selected">
          <span>Photo</span>
        </div>
      )}

      <Button
        variant="outline-secondary"
        size="sm"
        className={styles.changePhotoButton}
        onClick={() => setShow(true)}
        disabled={presets.length === 0 || saving}
      >
        {saving ? 'Saving…' : 'Change photo'}
      </Button>

      {error && (
        <p className="text-danger small mt-2" role="alert">
          {error}
        </p>
      )}

      <Modal show={show} onHide={() => setShow(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Choose a profile picture</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className={styles.pfpGrid} role="radiogroup" aria-label="Profile picture options">
            {presets.map((src) => (
              <button
                key={src}
                type="button"
                role="radio"
                aria-checked={picture === src}
                aria-label={src.split('/').pop()}
                className={`${styles.pfpOption} ${picture === src ? styles.pfpSelected : ''}`}
                onClick={() => choose(src)}
                disabled={saving}
              >
                <Image src={src} alt="" width={80} height={80} className={styles.pfpThumb} unoptimized />
              </button>
            ))}
          </div>
        </Modal.Body>
      </Modal>
    </>
  );
};

export default ProfilePicture;