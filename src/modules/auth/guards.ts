import { notFound, redirect } from 'next/navigation';
import { getCurrentAuthContext } from '@/modules/auth/service';
import type { AuthenticatedUser } from '@/modules/auth/types';

export async function requireAuthPage(
  nextPath: string,
): Promise<AuthenticatedUser> {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return ctx;
}

export async function requireAdminPage(): Promise<AuthenticatedUser> {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    redirect(`/login?next=${encodeURIComponent('/admin')}`);
  }
  if (!ctx.isAdmin) {
    notFound();
  }
  return ctx;
}
