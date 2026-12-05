import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CheckCircle2, MapPin, Truck } from 'lucide-react';
import { Breadcrumbs } from '@/components/shared/breadcrumbs';
import { StatusBadge } from '@/components/shared/status-badge';
import { RazorpayPaymentPanel } from '@/components/storefront/razorpay-payment-panel';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { formatInrFromPaise } from '@/lib/money';
import { toTelHref } from '@/lib/utils';
import { getCustomerOrderDetail } from '@/modules/auth/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Order Details',
  description: 'Detailed itemized snapshot and timeline for your order.',
};

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const order = await getCustomerOrderDetail(id);

  if (!order) {
    notFound();
  }

  const shippingAddress = (order.shipping_address_snapshot ?? {}) as Record<
    string,
    string | undefined
  >;
  const items = Array.isArray(order.order_items) ? order.order_items : [];
  const timeline = Array.isArray(order.order_status_history)
    ? order.order_status_history
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Breadcrumbs
            items={[
              { label: 'Account', href: '/account' },
              { label: 'Orders', href: '/account/orders' },
              { label: order.order_number },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-serif text-2xl font-semibold text-foreground">
              Order {order.order_number}
            </h2>
            <StatusBadge status={order.status} />
            <StatusBadge status={order.payment_status} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Placed on {new Date(order.created_at).toLocaleString('en-IN')}
          </p>
        </div>

        <Button variant="outline" size="sm" asChild>
          <Link href="/account/orders">
            <ArrowLeft className="size-4" />
            All Orders
          </Link>
        </Button>
      </div>

      {order.status === 'pending_payment' &&
        order.payment_method === 'razorpay' && (
          <RazorpayPaymentPanel
            orderId={order.id}
            orderNumber={order.order_number}
            totalPaise={Number(order.total_paise)}
            reservationExpiresAt={order.reservation_expires_at}
            showViewOrderLink={false}
          />
        )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="size-4 text-primary" />
              Shipping Address Snapshot
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="font-semibold text-foreground">
              {shippingAddress.recipient_name ?? 'Recipient'}
            </p>
            <p className="text-muted-foreground">{shippingAddress.line1}</p>
            <p className="text-muted-foreground">
              {shippingAddress.city}, {shippingAddress.state} -{' '}
              {shippingAddress.postal_code}
            </p>
            <p className="pt-1 text-xs text-muted-foreground">
              Phone:{' '}
              {shippingAddress.phone ? (
                <a
                  href={toTelHref(shippingAddress.phone)}
                  className="hover:text-primary hover:underline"
                >
                  {shippingAddress.phone}
                </a>
              ) : (
                '—'
              )}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Truck className="size-4 text-primary" />
              Dispatch & Tracking
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="text-muted-foreground">
              Carrier:{' '}
              <span className="font-medium text-foreground">
                {order.tracking_carrier ?? 'Pending dispatch'}
              </span>
            </p>
            <p className="text-muted-foreground">
              Tracking Reference:{' '}
              <span className="font-mono text-xs font-medium text-foreground">
                {order.tracking_number ?? '—'}
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Order Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3">
            {timeline.map((event) => (
              <li key={event.id} className="flex gap-3 text-sm">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                <div>
                  <p className="font-medium capitalize text-foreground">
                    {String(event.to_status).replaceAll('_', ' ')}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(event.created_at).toLocaleString('en-IN')}
                    {event.note ? ` · ${event.note}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Items & Totals</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="space-y-3">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-3 rounded-lg border border-border p-3 text-sm"
              >
                {item.image_url && (
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-secondary/40">
                    <Image
                      src={item.image_url}
                      alt={item.product_name}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground">
                    {item.product_name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.variant_title} · SKU {item.sku} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-semibold tabular-nums">
                  {formatInrFromPaise(Number(item.line_total_paise))}
                </span>
              </li>
            ))}
          </ul>

          <Separator />

          <div className="ml-auto max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="tabular-nums">
                {formatInrFromPaise(Number(order.subtotal_paise))}
              </span>
            </div>
            {Number(order.discount_paise) > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="tabular-nums">
                  -{formatInrFromPaise(Number(order.discount_paise))}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Delivery</span>
              <span className="tabular-nums">
                {Number(order.shipping_paise) === 0
                  ? 'FREE'
                  : formatInrFromPaise(Number(order.shipping_paise))}
              </span>
            </div>
            <Separator />
            <div className="flex justify-between text-base font-semibold">
              <span>Total</span>
              <span className="tabular-nums">
                {formatInrFromPaise(Number(order.total_paise))}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
