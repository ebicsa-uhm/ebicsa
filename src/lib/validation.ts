// src/lib/validation.ts
import * as Yup from 'yup';

const UH_EMAIL_REGEX = /^[^\s@]+@hawaii\.edu$/i;

/** Client + server-safe check for a @hawaii.edu address. */
export const isUhEmail = (email: string) => UH_EMAIL_REGEX.test(email.trim());

/** Shared Yup rule used by both the sign in and sign up forms. */
export const uhEmailSchema = Yup.string()
  .trim()
  .lowercase()
  .required('Email is required')
  .email('Email is invalid')
  .matches(UH_EMAIL_REGEX, 'Please use your @hawaii.edu email');