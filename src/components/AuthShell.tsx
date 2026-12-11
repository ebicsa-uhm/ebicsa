// src/components/AuthShell.tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Card, Col, Container, Row } from 'react-bootstrap';

const COPY = {
  signin: {
    headline: 'Your ICS plan,',
    accent: 'saved in one place.',
    body: 'Sign in to keep your setup, saved schedules, and chat history.',
  },
  signup: {
    headline: 'Plan your ICS path,',
    accent: 'starting today.',
    body: 'Create an account to save your setup, schedules, and chat history.',
  },
} as const;

/**
 * Persistent card for the sign in / sign up pages.
 * Because it lives in a layout, it is NOT re-mounted when switching tabs,
 * which is what lets the tab pill slide and the image text cross-fade.
 */
const AuthShell = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  const mode = pathname?.includes('/signup') ? 'signup' : 'signin';
  const copy = COPY[mode];

  return (
    <main className="signin-page">
      <Container>
        <Card className="signin-card border-0">
          <Row className="g-0">
            {/* left image */}
            <Col md={6} className="signin-image d-none d-md-flex">
              <div className="signin-image-text" key={mode}>
                <div className="smallStuff1">EBICSA</div>
                <h2 className="bigStuff1">
                  {copy.headline} <span className="bigStuff2">{copy.accent}</span>
                </h2>
                <p className="smallStuff2">{copy.body}</p>
              </div>
            </Col>

            {/* form side */}
            <Col md={6} className="signin-form-side">
              <div className="signin-form">
                <div className="signin-tabs" data-mode={mode}>
                  <span className="signin-tab-indicator" aria-hidden="true" />
                  <Link
                    href="/auth/signin"
                    className={`signin-tab${mode === 'signin' ? ' active' : ''}`}
                    aria-current={mode === 'signin' ? 'page' : undefined}
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/auth/signup"
                    className={`signin-tab${mode === 'signup' ? ' active' : ''}`}
                    aria-current={mode === 'signup' ? 'page' : undefined}
                  >
                    Sign up
                  </Link>
                </div>

                {/* page content (template.tsx animates this part) */}
                {children}
              </div>
            </Col>
          </Row>
        </Card>
      </Container>
    </main>
  );
};

export default AuthShell;
