'use client';

import { signIn } from 'next-auth/react'; // v5 compatible
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as Yup from 'yup';
import { useState } from 'react';
import { Card, Col, Container, Button, Form, Row, InputGroup } from 'react-bootstrap';
import { createUser } from '@/lib/dbActions';

type SignUpForm = {
  email: string;
  password: string;
  confirmPassword: string;
  // acceptTerms: boolean;
};

/** Bootstrap Icons "eye" (password is showing). */
const EyeIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" className="bi bi-eye" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M16 8s-3-5.5-8-5.5S0 8 0 8s3 5.5 8 5.5S16 8 16 8M1.173 8a13 13 0 0 1 1.66-2.043C4.12 4.668 5.88 3.5 8 3.5s3.879 1.168 5.168 2.457A13 13 0 0 1 14.828 8q-.086.13-.195.288c-.335.48-.83 1.12-1.465 1.755C11.879 11.332 10.119 12.5 8 12.5s-3.879-1.168-5.168-2.457A13 13 0 0 1 1.172 8z" />
    <path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M4.5 8a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0" />
  </svg>
);

/** Bootstrap Icons "eye-slash" (password is hidden). */
const EyeSlashIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" className="bi bi-eye-slash" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M13.359 11.238C15.06 9.72 16 8 16 8s-3-5.5-8-5.5a7 7 0 0 0-2.79.588l.77.771A6 6 0 0 1 8 3.5c2.12 0 3.879 1.168 5.168 2.457A13 13 0 0 1 14.828 8q-.086.13-.195.288c-.335.48-.83 1.12-1.465 1.755q-.247.248-.517.486z" />
    <path d="M11.297 9.176a3.5 3.5 0 0 0-4.474-4.474l.823.823a2.5 2.5 0 0 1 2.829 2.829zm-2.943 1.299.822.822a3.5 3.5 0 0 1-4.474-4.474l.823.823a2.5 2.5 0 0 0 2.829 2.829" />
    <path d="M3.35 5.47q-.27.24-.518.487A13 13 0 0 0 1.172 8l.195.288c.335.48.83 1.12 1.465 1.755C4.121 11.332 5.881 12.5 8 12.5c.716 0 1.39-.133 2.02-.36l.77.772A7 7 0 0 1 8 13.5C3 13.5 0 8 0 8s.939-1.721 2.641-3.238l.708.709zm10.296 8.884-12-12 .708-.708 12 12z" />
  </svg>
);

/** The sign up page. */
const SignUp = () => {
  const [showPassword, setShowPassword] = useState(false);
  const validationSchema = Yup.object().shape({
    email: Yup.string() // The email field thing. NEEDS a @hawaii.edu email for it to login.
      .required('Email is required')
      .email('Email is invalid')
      .matches(/^[^\s@]+@hawaii\.edu$/i, 'Please use your UH email (@hawaii.edu)'),
    password: Yup.string()
      .required('Password is required')
      .min(6, 'Password must be at least 6 characters')
      .max(40, 'Password must not exceed 40 characters'),
    confirmPassword: Yup.string()
      .required('Confirm Password is required')
      .oneOf([Yup.ref('password'), ''], 'Confirm Password does not match'),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SignUpForm>({
    resolver: yupResolver(validationSchema),
  });

  const onSubmit = async (data: SignUpForm) => {
    // console.log(JSON.stringify(data, null, 2));
    await createUser(data);
    // After creating, signIn with redirect to the home page
    await signIn('credentials', { callbackUrl: '/', ...data });
  };

  return (
    <main className="signin-page">
      <Container>
        <Card className="signin-card border-0">
          <Row className="g-0">
            {/* the left image thing */}
            <Col md={6} className="signin-image d-none d-md-flex">
              <div className="signin-image-text">
                <div className="smallStuff1">EBICSA</div>
                <h2 className="bigStuff1">
                  Plan your ICS path, <span className="bigStuff2">starting today.</span>
                </h2>
                <p className="smallStuff2">
                  Create an account to save your setup, schedules, and chat history.
                </p>
              </div>
            </Col>

            {/* the actual form itself */}
            <Col md={6} className="signin-form-side">
              <div className="signin-form">
                {/* the pill that switches n stuff */}
                <div className="signin-tabs">
                  <a href="/auth/signin" className="signin-tab">Sign in</a>
                  <a href="/auth/signup" className="signin-tab active">Sign up</a>
                </div>

                <h1 className="signin-title">Create your account</h1>
                <p className="subText1">Sign up with your UH email.</p>

                <Form onSubmit={handleSubmit(onSubmit)}>
                  <Form.Group controlId="signupEmail" className="mb-3">
                    <Form.Label>UH email</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="yourname@hawaii.edu"
                      isInvalid={!!errors.email}
                      {...register('email')}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.email?.message}
                    </Form.Control.Feedback>
                  </Form.Group>

                  <Form.Group controlId="signupPassword" className="mb-3">
                    <Form.Label>Password</Form.Label>
                    <InputGroup hasValidation>
                      <Form.Control
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Your password"
                        isInvalid={!!errors.password}
                        {...register('password')}
                      />
                      <button
                        type="button"
                        className="eyeButton"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeIcon /> : <EyeSlashIcon />}
                      </button>
                      <Form.Control.Feedback type="invalid">
                        {errors.password?.message}
                      </Form.Control.Feedback>
                    </InputGroup>
                  </Form.Group>

                  <Form.Group controlId="signupConfirmPassword">
                    <Form.Label>Confirm password</Form.Label>
                    <InputGroup hasValidation>
                      <Form.Control
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Re-enter your password"
                        isInvalid={!!errors.confirmPassword}
                        {...register('confirmPassword')}
                      />
                      <button
                        type="button"
                        className="eyeButton"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeIcon /> : <EyeSlashIcon />}
                      </button>
                      <Form.Control.Feedback type="invalid">
                        {errors.confirmPassword?.message}
                      </Form.Control.Feedback>
                    </InputGroup>
                  </Form.Group>

                  <Button type="submit" className="signin-submit mt-4 w-100">
                    Create account
                  </Button>
                </Form>

                <p className="text-center mt-3 subText1">
                  Already have an account?{' '}
                  <a href="/auth/signin" className="signin-link">Sign in</a>
                </p>
              </div>
            </Col>
          </Row>
        </Card>
      </Container>
    </main>
  );
};

export default SignUp;