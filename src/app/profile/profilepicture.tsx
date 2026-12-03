'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Button, Modal } from 'react-bootstrap';
import styles from './profile.module.css';

type Props = {
  initialPicture: string; // e.g. "/pfp/cat.png", or '' if none
  presets: string[];      // e.g. ["/pfp/cat.png", ...]
};

const ProfilePicture = ({ initialPicture, presets }: Props) => {
  const [picture, setPicture] = useState(initialPicture); // TODO: save to the database once the schema field is merged
  const [show, setShow] = useState(false);

  // clicking a preset applies it immediately and closes the picker
  const choose = (src: string) => {
    setPicture(src);
    setShow(false);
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
        disabled={presets.length === 0}
      >
        Change photo
      </Button>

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