'use client';

import { useState, useTransition } from 'react';
import { signOut } from 'next-auth/react';
import { Alert, Button, Form } from 'react-bootstrap';
import { deleteAccount } from './actions';

const DeleteAccountForm = () => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const canDelete = password.length > 0 && !isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await deleteAccount(password);
      if ('error' in result) {
        setError(result.error);
        return;
      }
      // the account is gone: clear the session cookie, then go to the success page
      await signOut({ callbackUrl: '/delete-profile-success' });
    });
  };

  return (
    <Form onSubmit={handleSubmit} className="signin-form p-0 mt-3">
      {error && <Alert variant="danger">{error}</Alert>}

      <Form.Group className="mb-4" controlId="confirmPassword">
        <Form.Label>Enter your password to confirm</Form.Label>
        <Form.Control
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
      </Form.Group>

      <div className="d-flex gap-2">
        <Button type="submit" variant="danger" className="rounded-pill px-4" disabled={!canDelete}>
          {isPending ? 'Deleting…' : 'Delete my account'}
        </Button>
        <Button href="/" variant="outline-secondary" className="rounded-pill px-4">
          Cancel
        </Button>
      </div>
    </Form>
  );
};

export default DeleteAccountForm;