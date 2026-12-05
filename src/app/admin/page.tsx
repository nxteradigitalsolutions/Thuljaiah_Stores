import type { Metadata } from 'next';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Clock,
  IndianRupee,
  Package,
  Plus,
  ShoppingBag,
  TicketPercent,
} from 'lucide-react';
import { DailyRevenueChart } from '@/components/admin/sales-charts';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { formatInrFromPaise } from '@/lib/money';
import { getAdminDashboardOverview } from '@/modules/admin/service';
import { requireAdminPage } from '@/modules/auth/guards';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Dashboard',
  description:
    'Monitor daily revenue, order fulfilment metrics, low-stock alerts, and quick store operations for Thuljaiah Stores.',
};

export default async function AdminOverviewPage() {
  await requireAdminPage();
  const overview = await getAdminDashboardOverview();

  return (
    <div className="animate-enter space-y-7">
      <PageHeader
        title="Admin Dashboard"
        description="Live store performance, order fulfillment queue, low-stock alerts, and quick operations."
        actions={
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="outline"
              asChild
              className="rounded-full border-border bg-card px-5 font-semibold hover:border-primary"
            >
              <Link href="/admin/orders">View All Orders</Link>
            </Button>
            <Button
              asChild
              className="rounded-full px-5 font-semibold shadow-md transition-transform hover:-translate-y-0.5 hover:bg-primary-container"
            >
              <Link href="/admin/products/new">
                <Plus className="size-4" />
                New Product
              </Link>
            </Button>
          </div>
        }
      />

      {/* Core 5 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Card className="card-3d rounded-xl border-primary/25 bg-card shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">
              Total Revenue
            </CardTitle>
            <span className="flex size-8 items-center justify-center rounded-md bg-indigo-tint text-primary">
              <IndianRupee className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="font-serif text-3xl font-bold tabular-nums">
              {formatInrFromPaise(overview.totalRevenuePaise)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Net of cancelled &amp; expired orders
            </p>
          </CardContent>
        </Card>

        <Card className="card-3d rounded-xl border-tertiary/25 bg-card shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">
              Total Orders
            </CardTitle>
            <span className="flex size-8 items-center justify-center rounded-md bg-lotus-rose-tint text-tertiary">
              <ShoppingBag className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="font-serif text-3xl font-bold tabular-nums">
              {overview.totalOrders}
            </p>
            <Link
              href="/admin/orders"
              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Manage orders <ArrowRight className="size-3" />
            </Link>
          </CardContent>
        </Card>

        <Card className="card-3d rounded-xl border-saffron-glow/40 bg-card shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">
              Pending Fulfillment
            </CardTitle>
            <span className="flex size-8 items-center justify-center rounded-md bg-marigold-tint text-secondary-accent">
              <Clock className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="font-serif text-3xl font-bold tabular-nums">
              {overview.pendingOrders}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Awaiting payment, pack, or delivery
            </p>
          </CardContent>
        </Card>

        <Card className="card-3d rounded-xl border-border/60 bg-card shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">
              Completed Orders
            </CardTitle>
            <span className="flex size-8 items-center justify-center rounded-md bg-success-container text-on-success-container">
              <CheckCircle2 className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="font-serif text-3xl font-bold tabular-nums">
              {overview.completedOrders}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Delivered · {overview.cancelledOrExpiredOrders} cancelled/expired
            </p>
          </CardContent>
        </Card>

        <Card className="card-3d rounded-xl border-lotus-coral/35 bg-card shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">
              Low-Stock SKUs
            </CardTitle>
            <span className="flex size-8 items-center justify-center rounded-md bg-lotus-tint text-destructive">
              <AlertTriangle className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="font-serif text-3xl font-bold tabular-nums">
              {overview.lowStockCount}
            </p>
            <Link
              href="/admin/inventory?lowStock=1"
              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-destructive hover:underline"
            >
              Restock inventory <ArrowRight className="size-3" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Revenue Visualization + Low Stock Queue */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="rounded-xl border-border/60 shadow-sm lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="font-serif text-2xl font-semibold">
                14-Day Daily Sales Trend
              </CardTitle>
              <CardDescription>
                Real-time revenue aggregated from stored orders.
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              asChild
              className="rounded-full text-primary hover:bg-indigo-tint"
            >
              <Link href="/admin/reports">
                Full Reports <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <DailyRevenueChart data={overview.dailyRevenueSeries} />
          </CardContent>
        </Card>

        <Card className="rounded-xl border-border/60 shadow-sm lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 font-serif text-2xl font-semibold">
                <Boxes className="size-5 text-primary" />
                Low Stock
              </CardTitle>
              <CardDescription>
                Variants at or below threshold.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              asChild
              className="rounded-full px-3.5 hover:bg-indigo-tint hover:text-primary"
            >
              <Link href="/admin/inventory?lowStock=1">All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {overview.lowStockItems.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                All active SKUs are comfortably above threshold.
              </p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {overview.lowStockItems.map((item) => (
                  <li
                    key={item.variantId}
                    className="flex items-center justify-between gap-3 rounded-lg border border-saffron-glow/40 bg-warning-container/40 p-3"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/admin/products/${item.productId}`}
                        className="block truncate font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {item.productName}
                      </Link>
                      <p className="truncate font-mono text-xs text-muted-foreground">
                        {item.variantTitle} · {item.sku}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        item.availableQty <= 0
                          ? 'bg-lotus-tint text-destructive'
                          : 'bg-warning-container text-on-warning-container'
                      }`}
                    >
                      {item.availableQty} left (min {item.threshold})
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Orders */}
      <Card className="overflow-hidden rounded-xl border-border/60 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="font-serif text-2xl font-semibold">
              Recent Orders
            </CardTitle>
            <CardDescription>
              Latest orders across Razorpay and Cash on Delivery.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            asChild
            className="rounded-full px-4 font-semibold text-primary hover:bg-indigo-tint"
          >
            <Link href="/admin/orders">
              View All <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-y border-border/60 bg-secondary text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/45">
                {overview.recentOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-sm text-muted-foreground"
                    >
                      No orders placed yet.
                    </td>
                  </tr>
                ) : (
                  overview.recentOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="transition-colors hover:bg-indigo-tint/25"
                    >
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="font-mono font-semibold text-primary hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {new Date(order.createdAt).toLocaleString('en-IN')}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-medium">
                        {order.customerLabel}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs uppercase text-muted-foreground">
                            {order.paymentMethod}
                          </span>
                          <StatusBadge status={order.paymentStatus} />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums">
                        {formatInrFromPaise(order.totalPaise)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          asChild
                          className="rounded-full bg-secondary px-4 font-semibold hover:border-primary hover:bg-indigo-tint hover:text-primary"
                        >
                          <Link href={`/admin/orders/${order.id}`}>Inspect</Link>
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

      {/* Bottom Quick Summary Bar */}
      <Card className="rounded-xl border-border/60 py-0 shadow-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 text-sm">
          <div className="flex flex-wrap items-center gap-6">
            <span className="flex items-center gap-2 text-muted-foreground">
              <Package className="size-4 text-primary" />
              <strong className="text-foreground tabular-nums">
                {overview.catalogProductCount}
              </strong>{' '}
              Catalogue Products
            </span>
            <span className="flex items-center gap-2 text-muted-foreground">
              <TicketPercent className="size-4 text-secondary-accent" />
              <strong className="text-foreground tabular-nums">
                {overview.activeCouponCount}
              </strong>{' '}
              Active Coupons
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              asChild
              className="rounded-full text-primary hover:bg-indigo-tint"
            >
              <Link href="/admin/coupons">Manage Coupons</Link>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              asChild
              className="rounded-full text-primary hover:bg-indigo-tint"
            >
              <Link href="/admin/settings">Store Settings</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
