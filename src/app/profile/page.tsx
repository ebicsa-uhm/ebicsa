import { redirect } from 'next/navigation';
import { Card, Container } from 'react-bootstrap';
import { getCurrentUserId } from '@/lib/db/current-user';
import styles from './profile.module.css';

const ProfilePage = async () => {
  // for signed in users only, redirects to 
  const userId = await getCurrentUserId();
  if (userId === null) redirect('/auth/signin');

  return (
    <main className={styles.page}>
      <Container>
        <Card className={styles.card}>
          <h1 className="signin-title">My Profile</h1>
          <p className="subText1">Keep your info up to date so we can plan your ICS path.</p>
        </Card>
      </Container>
    </main>
  );
};

export default ProfilePage;