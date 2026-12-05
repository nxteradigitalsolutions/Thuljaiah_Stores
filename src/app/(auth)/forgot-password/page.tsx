import type { Metadata } from 'next';
import { ForgotPasswordFormCard } from '@/components/auth/auth-forms';

export const metadata: Metadata = {
  title: 'Forgot Password',
  description: 'Request a password reset link for your Thuljaiah Stores account.',
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordFormCard />;
}
