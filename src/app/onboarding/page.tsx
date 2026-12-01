import { redirect } from 'next/navigation';
import { Card, Container } from 'react-bootstrap';
import { getCurrentUserId } from '@/lib/db/current-user';
import { getMyProfile } from '@/lib/db/profile';
import { DEGREE_PATHWAYS } from '@/data/icsCourses';
import OnboardingForm from './onboardingform';
import styles from './onboarding.module.css';

const TERM_NAMES = ['Spring', 'Summer', 'Fall'];

// Major options come straight from Jonathan's DEGREE_PATHWAYS: we SAVE the key and SHOW the label.
// Only key + label are passed on, so the form never receives the big course lists.
const MAJOR_OPTIONS = DEGREE_PATHWAYS.map((p) => ({ key: p.key, label: p.label }));

// Terms from the current one through 5 years ahead, like "Spring 2028". Built fresh each time so it never goes stale.
const buildTermOptions = (): string[] => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0 = January
  const currentTerm = month < 5 ? 0 : month < 8 ? 1 : 2; // Jan-May Spring, Jun-Jul Summer, Aug-Dec Fall
  const options: string[] = [];
  for (let y = year; y <= year + 5; y += 1) {
    for (let t = 0; t < 3; t += 1) {
      if (y === year && t < currentTerm) continue; // skip terms already past
      options.push(`${TERM_NAMES[t]} ${y}`);
    }
  }
  return options;
};

const OnboardingPage = async () => {
  // 1. signed in? getCurrentUserId returns null instead of throwing, so we can redirect cleanly
  const userId = await getCurrentUserId();
  if (userId === null) redirect('/auth/signin');

  // 2. already filled in? then there's nothing to onboard
  const profile = await getMyProfile();
  if (profile.name && profile.major && profile.expectedGrad) redirect('/');

  return (
    <main className={styles.page}>
      <Container>
        <Card className={styles.card}>
          <h1 className="signin-title">Tell us about you</h1>
          <p className="subText1">This helps us plan your ICS path.</p>
          <OnboardingForm
            initialName={profile.name ?? ''}
            majors={MAJOR_OPTIONS}
            terms={buildTermOptions()}
          />
        </Card>
      </Container>
    </main>
  );
};

export default OnboardingPage;