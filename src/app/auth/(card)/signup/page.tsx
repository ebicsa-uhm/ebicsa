// src/app/auth/signup/page.tsx
'use client';

import { signIn } from 'next-auth/react'; // v5 compatible
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as Yup from 'yup';
import Link from 'next/link';
import { Button, Form } from 'react-bootstrap';
import PasswordInput from '@/components/PasswordInput';
import { createUser } from '@/lib/dbActions';
import { uhEmailSchema } from '@/lib/validation';

type SignUpForm = {
  email: string;
  password: string;
  confirmPassword: string;
};

const validationSchema = Yup.object().shape({
  email: uhEmailSchema,
  password: Yup.string()
    .required('Password is required')
    .min(6, 'Password must be at least 6 characters')
    .max(40, 'Password must not exceed 40 characters'),
  confirmPassword: Yup.string()
    .required('Confirm Password is required')
    .oneOf([Yup.ref('password'), ''], 'Confirm Password does not match'),
});

/** The sign up page (card, image, and tabs come from auth/layout.tsx). */
const SignUp = () => {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignUpForm>({
    resolver: yupResolver(validationSchema),
  });

  const onSubmit = async (data: SignUpForm) => {
    const result = await createUser({ email: data.email, password: data.password });
    if (!result.ok) {
      setError('email', { message: result.message });
      return;
    }
    // After creating, sign in and send them to onboarding
    await signIn('credentials', {
      callbackUrl: '/onboarding',
      email: data.email.trim().toLowerCase(),
      password: data.password,
    });
  };

  return (
    <>
      <h1 className="signin-title">Create your account</h1>
      <p className="subText1">Sign up with your UH email.</p>

      <Form noValidate onSubmit={handleSubmit(onSubmit)}>
        <Form.Group controlId="signupEmail" className="mb-3">
          <Form.Label>UH email</Form.Label>
          <Form.Control
            type="email"
            autoComplete="email"
            placeholder="yourname@hawaii.edu"
            isInvalid={!!errors.email}
            {...register('email')}
          />
          <Form.Control.Feedback type="invalid">{errors.email?.message}</Form.Control.Feedback>
        </Form.Group>

        <Form.Group controlId="signupPassword" className="mb-3">
          <Form.Label>Password</Form.Label>
          <PasswordInput
            id="signupPassword"
            autoComplete="new-password"
            placeholder="Your password"
            isInvalid={!!errors.password}
            {...register('password')}
          />
          <Form.Control.Feedback type="invalid" className="d-block">
            {errors.password?.message}
          </Form.Control.Feedback>
        </Form.Group>

        <Form.Group controlId="signupConfirmPassword">
          <Form.Label>Confirm password</Form.Label>
          <PasswordInput
            id="signupConfirmPassword"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            isInvalid={!!errors.confirmPassword}
            {...register('confirmPassword')}
          />
          <Form.Control.Feedback type="invalid" className="d-block">
            {errors.confirmPassword?.message}
          </Form.Control.Feedback>
        </Form.Group>

        <Button type="submit" className="signin-submit mt-4 w-100" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </Form>

      <p className="text-center mt-3 subText1">
        Already have an account?{' '}
        <Link href="/auth/signin" className="signin-link">
          Sign in
        </Link>
      </p>
    </>
  );
};

export default SignUp;