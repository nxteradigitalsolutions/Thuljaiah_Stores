import type { Metadata } from 'next';
import {
  DailyRevenueChart,
  MonthlyRevenueBars,
} from '@/components/admin/sales-charts';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { formatInrFromPaise } from '@/lib/money';
import { getAdminReportsData } from '@/modules/admin/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Reports & Analytics',
  description:
    'Analyze daily and monthly revenue, top-selling SKUs, low-stock items, and CSV exports.',
};

export default async function AdminReportsPage() {
  const reports = await getAdminReportsData();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Sales, Product & Inventory Reports"
        description="Real-time operational analytics calculated from live orders, order snapshots, and inventory records."
      />

      {/* Daily & Monthly Sales Visualizations */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="font-serif text-xl">
              Daily Sales (Last 14 Days)
            </CardTitle>
            <CardDescription>
              Daily order volume and recognized revenue in INR.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <DailyRevenueChart data={reports.dailySales} height={190} />
            <div className="max-h-60 overflow-x-auto overflow-y-auto rounded-md border border-border">
              <table className="w-full min-w-[420px] text-left text-xs">
                <thead className="border-b border-border bg-secondary/40 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Date (IST)</th>
                    <th className="px-3 py-2 text-right">Orders</th>
                    <th className="px-3 py-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {[...reports.dailySales].reverse().map((day) => (
                    <tr key={day.date}>
                      <td className="px-3 py-2 font-medium">{day.label}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {day.orderCount}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatInrFromPaise(day.revenuePaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="font-serif text-xl">
              Monthly Sales (Last 6 Months)
            </CardTitle>
            <CardDescription>
              Month-over-month revenue and order velocity.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <MonthlyRevenueBars data={reports.monthlySales} />
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full min-w-[420px] text-left text-xs">
                <thead className="border-b border-border bg-secondary/40 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Month</th>
                    <th className="px-3 py-2 text-right">Orders</th>
                    <th className="px-3 py-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {[...reports.monthlySales].reverse().map((m) => (
                    <tr key={m.month}>
                      <td className="px-3 py-2 font-medium">{m.label}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {m.orderCount}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatInrFromPaise(m.revenuePaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Order Statistics & Payment Breakdown */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-xl">
              Order Statistics by Status
            </CardTitle>
            <CardDescription>
              Distribution of all orders across lifecycle stages.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {reports.orderStatsByStatus.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No order statistics available yet.
              </p>
            ) : (
              <div className="space-y-3 text-sm">
                {reports.orderStatsByStatus.map((stat) => (
                  <div
                    key={stat.status}
                    className="flex items-center justify-between rounded-md border border-border px-3 py-2"
                  >
                    <StatusBadge status={stat.status} />
                    <div className="text-right tabular-nums">
                      <span className="font-semibold">{stat.count}</span>{' '}
                      <span className="text-xs text-muted-foreground">
                        ({formatInrFromPaise(stat.valuePaise)})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-xl font-semibold">
              Inventory Summary
            </CardTitle>
            <CardDescription>
              Active SKU stock valuation, reservations, and stock health.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border border-primary/20 bg-indigo-tint/35 p-3.5">
              <p className="text-xs text-muted-foreground">Active SKUs</p>
              <p className="font-serif text-2xl font-bold tabular-nums">
                {reports.inventorySummary.totalSkus}
              </p>
            </div>
            <div className="rounded-lg border border-saffron-glow/35 bg-marigold-tint/45 p-3.5">
              <p className="text-xs text-muted-foreground">Stock Valuation</p>
              <p className="font-serif text-2xl font-bold tabular-nums">
                {formatInrFromPaise(
                  reports.inventorySummary.inventoryValuationPaise,
                )}
              </p>
            </div>
            <div className="rounded-lg border border-border/60 bg-secondary p-3.5">
              <p className="text-xs text-muted-foreground">
                On-Hand / Reserved
              </p>
              <p className="font-serif text-xl font-semibold tabular-nums">
                {reports.inventorySummary.totalStockUnits} /{' '}
                {reports.inventorySummary.totalReservedUnits}
              </p>
            </div>
            <div className="rounded-lg border border-lotus-coral/30 bg-lotus-tint/45 p-3.5">
              <p className="text-xs text-muted-foreground">
                Low-Stock / Out-of-Stock
              </p>
              <p className="font-serif text-xl font-semibold tabular-nums">
                {reports.inventorySummary.lowStockSkus} /{' '}
                {reports.inventorySummary.outOfStockSkus}
              </p>
            </div>

            {reports.paymentMethodBreakdown.length > 0 && (
              <div className="col-span-2 rounded-lg border border-border/60 bg-secondary p-3.5">
                <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                  Payment Method Split
                </p>
                <div className="flex flex-wrap gap-4">
                  {reports.paymentMethodBreakdown.map((pm) => (
                    <div key={pm.method} className="text-xs">
                      <span className="font-semibold uppercase">
                        {pm.method}:
                      </span>{' '}
                      {pm.orderCount} orders (
                      {formatInrFromPaise(pm.revenuePaise)})
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Product Performance */}
      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">
            Top Performing Products
          </CardTitle>
          <CardDescription>
            Ranked by gross item revenue across confirmed and delivered orders.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3 text-right">Units Sold</th>
                  <th className="px-4 py-3 text-right">Gross Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {reports.topProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-sm text-muted-foreground"
                    >
                      No product sales data recorded yet.
                    </td>
                  </tr>
                ) : (
                  reports.topProducts.map((item) => (
                    <tr key={`${item.sku}:${item.productName}`}>
                      <td className="px-4 py-3 font-medium">
                        {item.productName}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {item.sku}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {item.unitsSold}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatInrFromPaise(item.revenuePaise)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
