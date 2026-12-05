import type { Metadata } from 'next';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { PaginationControls } from '@/components/shared/pagination-controls';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatInrFromPaise } from '@/lib/money';
import { toMailtoHref, toTelHref } from '@/lib/utils';
import { listAdminCustomers } from '@/modules/admin/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Customers',
  description:
    'Search registered Thuljaiah Stores customers, contact details, order history counts, and lifetime spend.',
};

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const page = params.page ? Math.max(1, Number(params.page) || 1) : 1;
  const search = params.q?.trim() || undefined;

  const customers = await listAdminCustomers({
    page,
    pageSize: 20,
    search,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Registered customer accounts and order summaries (private street addresses are only visible inside specific order dispatches)."
      />

      <form
        method="get"
        className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-4"
      >
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={search ?? ''}
            placeholder="Search by customer name or email"
            className="pl-9"
          />
        </div>
        <Button type="submit" size="sm">
          Search
        </Button>
        {search && (
          <Button type="button" variant="ghost" size="sm" asChild>
            <Link href="/admin/customers">Reset</Link>
          </Button>
        )}
      </form>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Lifetime Spend</th>
                  <th className="px-4 py-3 text-right">Last Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {customers.items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-sm text-muted-foreground"
                    >
                      No customers found.
                    </td>
                  </tr>
                ) : (
                  customers.items.map((c) => (
                    <tr key={c.id} className="hover:bg-secondary/20">
                      <td className="px-4 py-3 font-medium">
                        {c.fullName}
                        <p className="text-xs text-muted-foreground">
                          Joined{' '}
                          {new Date(c.createdAt).toLocaleDateString('en-IN')}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        <a
                          href={toMailtoHref(c.email)}
                          className="hover:text-primary hover:underline"
                        >
                          {c.email}
                        </a>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {c.phone ? (
                          <a
                            href={toTelHref(c.phone)}
                            className="hover:text-primary hover:underline"
                          >
                            {c.phone}
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {c.orderCount}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatInrFromPaise(c.totalSpentPaise)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                        {c.lastOrderAt
                          ? new Date(c.lastOrderAt).toLocaleDateString('en-IN')
                          : 'Never'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <PaginationControls
        basePath="/admin/customers"
        currentPage={customers.page}
        totalPages={customers.totalPages}
        searchParams={params}
      />
    </div>
  );
}
