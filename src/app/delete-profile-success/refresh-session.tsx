'use client';

import { useEffect } from 'react';
import { signOut } from 'next-auth/react';

const RefreshSession = () => {
  useEffect(() => {
    signOut({ redirect: false });
  }, []);

  return null;
};

export default RefreshSession;