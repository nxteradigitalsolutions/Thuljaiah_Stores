import type { Metadata } from 'next';
import { RegisterFormCard } from '@/components/auth/auth-forms';
import { sanitizeNextPath } from '@/modules/auth/schema';

export const metadata: Metadata = {
  title: 'Create Account',
  description: 'Create your Thuljaiah Stores customer account.',
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const safeNext = params.next ? sanitizeNextPath(params.next, '/account') : undefined;

  return <RegisterFormCard nextPath={safeNext} />;
}
