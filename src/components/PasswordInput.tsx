// src/components/PasswordInput.tsx
'use client';

import { forwardRef, useState, type InputHTMLAttributes } from 'react';

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  isInvalid?: boolean;
};

/** Password field with a show/hide (eye) toggle. Works with react-hook-form's register(). */
const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ isInvalid, className, ...rest }, ref) => {
    const [visible, setVisible] = useState(false);

    return (
      <div className="password-field">
        <input
          {...rest}
          ref={ref}
          type={visible ? 'text' : 'password'}
          className={`form-control${isInvalid ? ' is-invalid' : ''}${className ? ` ${className}` : ''}`}
        />
        <button
          type="button"
          className="password-toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            <line className="slash" x1="3" y1="3" x2="21" y2="21" />
          </svg>
        </button>
      </div>
    );
  },
);

PasswordInput.displayName = 'PasswordInput';

export default PasswordInput;
