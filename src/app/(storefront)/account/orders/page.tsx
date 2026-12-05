import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Package } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardHeader } from '@/components/ui/card';
import { formatInrFromPaise } from '@/lib/money';
import { getCustomerOrders } from '@/modules/auth/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Order History',
  description: 'View your past and active Thuljaiah Stores orders.',
};

export default async function AccountOrdersPage() {
  const orders = await getCustomerOrders();

  if (orders.length === 0) {
    return (
      <EmptyState
        icon={<Package className="size-6" />}
        title="No orders placed yet"
        description="Once you place an order, it will appear here with full tracking and invoice details."
        action={
          <Button asChild className="rounded-full px-6">
            <Link href="/products">Start Shopping</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="animate-enter space-y-4">
      {orders.map((order) => (
        <Card
          key={order.id}
          className="card-3d rounded-xl border-border/60 bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-xl"
        >
          <CardHeader className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-sm font-semibold text-primary">
                  {order.orderNumber}
                </span>
                <StatusBadge status={order.status} />
                <StatusBadge status={order.paymentStatus} />
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                Placed on {new Date(order.createdAt).toLocaleString('en-IN')} ·{' '}
                {order.paymentMethod === 'razorpay'
                  ? 'Razorpay Online'
                  : 'Cash on Delivery'}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-muted-foreground">Total</p>
              <p className="font-serif text-2xl font-bold text-foreground tabular-nums">
                {formatInrFromPaise(order.totalPaise)}
              </p>
            </div>
          </CardHeader>
          <CardFooter className="justify-end border-t border-border/45 px-6 py-3.5">
            <Button
              variant="outline"
              size="sm"
              asChild
              className="rounded-full border-border bg-secondary px-5 font-semibold text-primary hover:bg-indigo-tint hover:text-primary"
            >
              <Link href={`/account/orders/${order.id}`}>
                <span>View Details</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
