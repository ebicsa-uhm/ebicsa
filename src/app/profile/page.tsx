import { redirect } from 'next/navigation';
import { readdir } from 'fs/promises';
import path from 'path';
import { Button, Card, Container } from 'react-bootstrap';
import { getCurrentUserId } from '@/lib/db/current-user';
import styles from './profile.module.css';
import { DEGREE_PATHWAYS } from '@/data/icsCourses'; // static pathway list (not a database call)
import ProfileForm from './profileform';
import CompletedCourses from './completedcourses';
import ProfilePicture from './profilepicture';
import TranscriptImport from './transcriptimport'; // Issue 38: upload a STAR transcript PDF (Rod OK'd adding it here)
import { getMyProfile } from '@/lib/db/profile';
import { getIcsCoursesForChecklist, getMyCompletedCourses } from '@/lib/db/completed-courses';

const TERM_NAMES = ['Spring', 'Summer', 'Fall'];

// dropdown menu for the majors
const MAJOR_OPTIONS = DEGREE_PATHWAYS.map((p) => ({ key: p.key, label: p.label }));

// term dropdown (same as onboarding options)
const buildTermOptions = (): string[] => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const currentTerm = month < 5 ? 0 : month < 8 ? 1 : 2;
  const options: string[] = [];
  for (let y = year; y <= year + 5; y += 1) {
    for (let t = 0; t < 3; t += 1) {
      if (y === year && t < currentTerm) continue;
      options.push(`${TERM_NAMES[t]} ${y}`);
    }
  }
  return options;
};

// lists the preset images in public/pfp
const getPfpPresets = async (): Promise<string[]> => {
  try {
    const files = await readdir(path.join(process.cwd(), 'public', 'pfp'));
    return files
      .filter((f) => /\.(png|jpe?g|webp|svg|gif)$/i.test(f))
      .sort()
      .map((f) => `/pfp/${f}`);
  } catch {
    return [];
  }
};

const ProfilePage = async () => {
  // for signed in users only, redirects to the sign in page
  const userId = await getCurrentUserId();
  if (userId === null) redirect('/auth/signin');

  const [profileData, icsCourses, completedRows, pfpPresets] = await Promise.all([
    getMyProfile(),
    getIcsCoursesForChecklist(),
    getMyCompletedCourses(),
    getPfpPresets(),
  ]);

  const profile = {
    name: profileData?.name ?? '',
    major: profileData?.major ?? '',
    expectedGrad: profileData?.expectedGrad ?? '',
    // TODO: replace with profileData?.profilePicture ?? '' once the schema field is merged
    profilePicture: '',
  };

  const initialMajor = MAJOR_OPTIONS.find((m) => m.key === profile.major)?.key ?? '';

  // keep a saved term that's already in the past selectable
  const terms = buildTermOptions();
  if (profile.expectedGrad && !terms.includes(profile.expectedGrad)) terms.unshift(profile.expectedGrad);

  const initialCompleted = completedRows.map((c) => c.courseCode);

  return (
    <main className={styles.page}>
      <Container>
        <Card className={styles.card}>
          <div className={styles.profileLayout}>
            <div className={styles.avatarColumn}>
              <ProfilePicture initialPicture={profile.profilePicture} presets={pfpPresets} />
            </div>

            <div className={styles.formColumn}>
              <h1 className="signin-title">My Profile</h1>
              <p className="subText1">You can change the details about you here!</p>
              <ProfileForm
                initialName={profile.name}
                initialMajor={initialMajor}
                initialExpectedGrad={profile.expectedGrad}
                majors={MAJOR_OPTIONS}
                terms={terms}
              />
            </div>
          </div>
        </Card>

        <Card className={styles.card}>
          <h2 className={styles.sectionTitle}>Completed Courses</h2>
          <p className="subText1">Check off completed ICS courses or add prerequisite courses by code.</p>
          <TranscriptImport />
          <CompletedCourses
            key={completedRows.map((row) => row.courseCode).join(',')} // Issue 38: when a transcript save adds courses, this changes, so the checklist rebuilds ticked
            icsCourses={icsCourses}
            initialCompleted={initialCompleted}
          />
        </Card>

        <Card className={styles.card}>
          <h2 className={styles.sectionTitle}>Password</h2>
          <p className="subText1">Want to update your password?</p>
          <Button href="/auth/change-password" className="signin-submit">
            Change password
          </Button>
        </Card>
      </Container>
    </main>
  );
};

export default ProfilePage;