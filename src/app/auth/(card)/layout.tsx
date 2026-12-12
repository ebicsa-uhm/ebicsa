// app/auth/layout.tsx
import AuthShell from '@/components/AuthShell';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthShell>{children}</AuthShell>;
}