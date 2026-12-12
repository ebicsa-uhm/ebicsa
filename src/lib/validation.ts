// src/lib/validation.ts
import * as Yup from 'yup';

const UH_EMAIL_REGEX = /^[^\s@]+@hawaii\.edu$/i;

/** Non-UH accounts that are allowed anyway (shared test accounts). */
const EXCEPTION_EMAILS = ['john@foo.com', 'admin@foo.com'];

/** Client + server-safe check: @hawaii.edu, or one of the exception emails. */
export const isUhEmail = (email: string) => {
  const normalized = email.trim().toLowerCase();
  return UH_EMAIL_REGEX.test(normalized) || EXCEPTION_EMAILS.includes(normalized);
};

/** Shared Yup rule used by both the sign in and sign up forms. */
export const uhEmailSchema = Yup.string()
  .trim()
  .lowercase()
  .required('Email is required')
  .email('Email is invalid')
  .test('uh-email', 'Please use your @hawaii.edu email', (value) => isUhEmail(value ?? ''));