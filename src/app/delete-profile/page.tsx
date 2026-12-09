import { redirect } from 'next/navigation';
import { Card, Container } from 'react-bootstrap';
import { getCurrentUserId } from '@/lib/db/current-user';
import DeleteAccountForm from './deleteaccountform';
import styles from './delete-profile.module.css';

const DeleteProfile = async () => {
  // signed in? if not, send them to sign in
  const userId = await getCurrentUserId();
  if (userId === null) redirect('/auth/signin');

  return (
    <main className={styles.page}>
      <Container>
        <Card className={styles.card}>
          <h1 className="signin-title">Delete your account</h1>
          <p className="subText1">
            This permanently removes your profile and saved schedules. This can&apos;t be undone.
          </p>
          <DeleteAccountForm />
        </Card>
      </Container>
    </main>
  );
};

export default DeleteProfile;