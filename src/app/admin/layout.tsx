import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { AdminSidebar } from '@/components/layout/admin-sidebar';
import { Button } from '@/components/ui/button';
import { requireAdminPage } from '@/modules/auth/guards';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Console',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const adminUser = await requireAdminPage();

  return (
    <div className="flex min-h-screen flex-col bg-background lg:flex-row">
      <AdminSidebar adminEmail={adminUser.email} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="hidden h-16 items-center justify-between border-b border-border/60 bg-card px-6 lg:flex lg:px-8">
          <p className="text-xs font-medium text-muted-foreground">
            Store Operations &amp; Analytics · Signed in as{' '}
            <span className="font-semibold text-foreground">
              {adminUser.email}
            </span>
          </p>
          <Button
            variant="outline"
            size="sm"
            asChild
            className="rounded-full border-border bg-secondary px-4 font-semibold hover:bg-indigo-tint hover:text-primary"
          >
            <Link href="/">
              View Storefront
              <ExternalLink className="size-3.5" />
            </Link>
          </Button>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
