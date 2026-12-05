import type { Metadata } from 'next';
import { ResetPasswordFormCard } from '@/components/auth/auth-forms';
import { requireAuthPage } from '@/modules/auth/guards';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Reset Password',
  description: 'Set a new password for your Thuljaiah Stores account.',
};

export default async function ResetPasswordPage() {
  await requireAuthPage('/reset-password');
  return <ResetPasswordFormCard />;
}
