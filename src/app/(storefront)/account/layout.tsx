import type { ReactNode } from 'react';
import { AccountNav } from '@/components/account/account-nav';
import { Breadcrumbs } from '@/components/shared/breadcrumbs';
import { PageHeader } from '@/components/shared/page-header';
import { requireAuthPage } from '@/modules/auth/guards';

export const dynamic = 'force-dynamic';

export default async function AccountLayout({
  children,
}: {
  children: ReactNode;
}) {
  const authUser = await requireAuthPage('/account');

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[{ label: 'Home', href: '/' }, { label: 'My Account' }]}
      />
      <PageHeader
        title="My Account"
        description={`Signed in as ${authUser.email}`}
        className="mb-8"
      />
      <div className="grid gap-8 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <AccountNav />
        </aside>
        <div className="lg:col-span-9">{children}</div>
      </div>
    </div>
  );
}
