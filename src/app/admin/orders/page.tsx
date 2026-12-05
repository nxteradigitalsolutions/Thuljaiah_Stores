import type { Metadata } from 'next';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { PaginationControls } from '@/components/shared/pagination-controls';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatInrFromPaise } from '@/lib/money';
import { ORDER_STATUS_VALUES } from '@/modules/admin/schema';
import { listAdminOrders } from '@/modules/admin/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Orders',
  description:
    'Search customer orders, filter by status, and manage fulfilment in Thuljaiah Stores admin.',
};

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const page = params.page ? Math.max(1, Number(params.page) || 1) : 1;
  const status =
    params.status &&
    (ORDER_STATUS_VALUES as readonly string[]).includes(params.status)
      ? params.status
      : undefined;
  const search = params.q?.trim() || undefined;

  const orders = await listAdminOrders({
    page,
    pageSize: 20,
    status,
    search,
  });

  return (
    <div className="animate-enter space-y-6">
      <PageHeader
        title="Orders"
        description="Inspect orders, track payment statuses, advance fulfillment, cancel, or process refunds."
      />

      {/* Filter Bar */}
      <form
        method="get"
        className="flex flex-wrap items-center gap-3 rounded-xl border border-border/60 bg-card p-4 shadow-sm"
      >
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={search ?? ''}
            placeholder="Search order number (e.g. TS-2026...)"
            className="bg-secondary pl-10 focus:bg-card"
          />
        </div>
        <select
          name="status"
          defaultValue={status ?? ''}
          className="h-9 rounded-md border border-border bg-secondary px-3.5 text-sm text-foreground focus:border-primary focus:outline-none"
          aria-label="Filter by order status"
        >
          <option value="">All Statuses</option>
          {ORDER_STATUS_VALUES.map((st) => (
            <option key={st} value={st}>
              {st.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
        <Button
          type="submit"
          size="sm"
          className="rounded-full px-6 font-semibold shadow-xs transition-transform hover:-translate-y-0.5 hover:bg-primary-container"
        >
          Filter
        </Button>
        {(status || search) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            asChild
            className="rounded-full"
          >
            <Link href="/admin/orders">Reset</Link>
          </Button>
        )}
      </form>

      <Card className="overflow-hidden rounded-xl border-border/60 py-0 shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border/60 bg-secondary text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-5 py-3.5">Order #</th>
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-5 py-3.5">Items</th>
                  <th className="px-5 py-3.5">Order Status</th>
                  <th className="px-5 py-3.5">Payment</th>
                  <th className="px-5 py-3.5 text-right">Total</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/45">
                {orders.items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-sm text-muted-foreground"
                    >
                      No orders match your filter criteria.
                    </td>
                  </tr>
                ) : (
                  orders.items.map((order) => (
                    <tr
                      key={order.id}
                      className="transition-colors hover:bg-indigo-tint/25"
                    >
                      <td className="px-5 py-4">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="font-mono text-sm font-semibold text-primary hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {new Date(order.createdAt).toLocaleString('en-IN')}
                        </p>
                      </td>
                      <td className="px-5 py-4 font-medium">
                        {order.customerName}
                      </td>
                      <td className="px-5 py-4 tabular-nums text-muted-foreground">
                        {order.itemCount}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs uppercase text-muted-foreground">
                            {order.paymentMethod}
                          </span>
                          <StatusBadge status={order.paymentStatus} />
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right font-semibold tabular-nums">
                        {formatInrFromPaise(order.totalPaise)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          asChild
                          className="rounded-full bg-secondary px-4 font-semibold hover:border-primary hover:bg-indigo-tint hover:text-primary"
                        >
                          <Link href={`/admin/orders/${order.id}`}>Manage</Link>
                        </Button>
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
        basePath="/admin/orders"
        currentPage={orders.page}
        totalPages={orders.totalPages}
        searchParams={params}
      />
    </div>
  );
}
