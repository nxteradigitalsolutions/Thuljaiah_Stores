import type { Metadata } from 'next';
import { VerifyEmailCard } from '@/components/auth/auth-forms';

export const metadata: Metadata = {
  title: 'Verify Email',
  description: 'Verify your email address to activate your account.',
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const params = await searchParams;
  return <VerifyEmailCard email={params.email} />;
}
