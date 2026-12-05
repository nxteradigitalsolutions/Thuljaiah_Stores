import type { Metadata } from 'next';
import { LoginFormCard } from '@/components/auth/auth-forms';
import { sanitizeNextPath } from '@/modules/auth/schema';

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to your Thuljaiah Stores customer account.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const safeNext = params.next ? sanitizeNextPath(params.next, '/account') : undefined;

  return <LoginFormCard nextPath={safeNext} initialError={params.error} />;
}
