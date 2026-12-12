// src/app/auth/signin/page.tsx
'use client';

import { signIn } from 'next-auth/react'; // v5 compatible
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as Yup from 'yup';
import Link from 'next/link';
import { Button, Form } from 'react-bootstrap';
import PasswordInput from '@/components/PasswordInput';

type SignInForm = {
  email: string;
  password: string;
};

const validationSchema = Yup.object().shape({
  email: Yup.string().required('Email is required').email('Enter a valid email'),
  password: Yup.string().required('Password is required'),
});

/** The sign in page (card, image, and tabs come from auth/layout.tsx). */
const SignIn = () => {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInForm>({
    resolver: yupResolver(validationSchema),
  });

  const onSubmit = async (data: SignInForm) => {
    await signIn('credentials', {
      callbackUrl: '/',
      email: data.email,
      password: data.password,
    });
  };

  return (
    <>
      <h1 className="signin-title">Welcome back</h1>
      <p className="subText1">Sign in with your UH email.</p>

      <Form noValidate onSubmit={handleSubmit(onSubmit)}>
        <Form.Group controlId="signinEmail" className="mb-3">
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

        <Form.Group controlId="signinPassword">
          <div className="d-flex justify-content-between">
            <Form.Label>Password</Form.Label>
            <a href="/signin/forgot-password" className="signin-link small">
              Forgot password?
            </a>
          </div>
          <PasswordInput
            id="signinPassword"
            autoComplete="current-password"
            placeholder="Your password"
            isInvalid={!!errors.password}
            {...register('password')}
          />
          <Form.Control.Feedback type="invalid" className="d-block">
            {errors.password?.message}
          </Form.Control.Feedback>
        </Form.Group>

        <Button type="submit" className="signin-submit mt-4 w-100" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </Form>

      <p className="text-center mt-3 subText1">
        New to EBICSA?{' '}
        <Link href="/auth/signup" className="signin-link">
          Create an account
        </Link>
      </p>
    </>
  );
};

export default SignIn;