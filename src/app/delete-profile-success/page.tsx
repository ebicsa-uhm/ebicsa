import Link from 'next/link';
import { Card, Container } from 'react-bootstrap';
import RefreshSession from './refresh-session';
import styles from './delete-profile-success.module.css';

const AccountDeleted = () => (
  <main className={styles.page}>
    <RefreshSession />
    <Container>
      <Card className={styles.card} role="status">
        <h1 className="signin-title">Your account has been deleted</h1>
        <p className="subText1">
          Your profile and saved schedules were permanently removed, and you&apos;ve been signed out.
        </p>
        <Link href="/" className="btn btn-outline-secondary rounded-pill px-4 align-self-start">
          Back to home
        </Link>
      </Card>
    </Container>
  </main>
);

export default AccountDeleted;