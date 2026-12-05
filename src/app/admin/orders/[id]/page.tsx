import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  MapPin,
  User,
} from 'lucide-react';
import { AdminOrderActionsClient } from '@/components/admin/order-actions-client';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { AppError } from '@/lib/errors';
import { formatInrFromPaise } from '@/lib/money';
import { toMailtoHref, toTelHref } from '@/lib/utils';
import { getAdminOrderDetail } from '@/modules/admin/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Order Detail',
  description:
    'Review customer shipping info, payment transactions, and update fulfilment status for a store order.',
};

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let order;
  try {
    order = await getAdminOrderDetail(id);
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 404) {
      notFound();
    }
    throw err;
  }

  const capturedPayment = order.payments.find((p) => p.status === 'captured');
  const committedRefundPaise = order.refunds
    .filter((r) => r.status === 'pending' || r.status === 'processed')
    .reduce((sum, r) => sum + r.amountPaise, 0);
  const refundableRemainingPaise = capturedPayment
    ? Math.max(0, capturedPayment.amountPaise - committedRefundPaise)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-serif text-2xl font-semibold text-foreground">
              Order {order.orderNumber}
            </h1>
            <StatusBadge status={order.status} />
            <StatusBadge status={order.paymentStatus} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Placed on {new Date(order.createdAt).toLocaleString('en-IN')} ·{' '}
            <span className="uppercase">{order.paymentMethod}</span>
            {order.couponCode ? ` · Coupon ${order.couponCode}` : ''}
          </p>
        </div>

        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/orders">
            <ArrowLeft className="size-4" />
            All Orders
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Customer, Items, Payments, Timeline */}
        <div className="space-y-6 lg:col-span-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <User className="size-4 text-primary" />
                  Customer
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="font-semibold">
                  {order.customer?.fullName ?? order.shippingAddress.recipientName}
                </p>
                <p className="text-muted-foreground">
                  {order.customer?.email ? (
                    <a
                      href={toMailtoHref(order.customer.email)}
                      className="hover:text-primary hover:underline"
                    >
                      {order.customer.email}
                    </a>
                  ) : (
                    '—'
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  Phone:{' '}
                  <a
                    href={toTelHref(
                      order.customer?.phone ?? order.shippingAddress.phone,
                    )}
                    className="hover:text-primary hover:underline"
                  >
                    {order.customer?.phone ?? order.shippingAddress.phone}
                  </a>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <MapPin className="size-4 text-primary" />
                  Delivery Address Snapshot
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="font-semibold">
                  {order.shippingAddress.recipientName}
                </p>
                <p className="text-muted-foreground">
                  {order.shippingAddress.line1}
                  {order.shippingAddress.line2
                    ? `, ${order.shippingAddress.line2}`
                    : ''}
                </p>
                <p className="text-muted-foreground">
                  {order.shippingAddress.city}, {order.shippingAddress.state} -{' '}
                  {order.shippingAddress.postalCode}
                </p>
                <p className="text-xs text-muted-foreground">
                  Phone:{' '}
                  <a
                    href={toTelHref(order.shippingAddress.phone)}
                    className="hover:text-primary hover:underline"
                  >
                    {order.shippingAddress.phone}
                  </a>
                </p>
              </CardContent>
            </Card>
          </div>

          {order.customerNotes && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">
                  Customer Delivery Notes
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {order.customerNotes}
              </CardContent>
            </Card>
          )}

          {/* Items & Financial Summary */}
          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl">
                Order Items &amp; Totals
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="space-y-3">
                {order.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-lg border border-border p-3 text-sm"
                  >
                    {item.imageUrl && (
                      <div className="relative size-12 shrink-0 overflow-hidden rounded-md bg-secondary/40">
                        <Image
                          src={item.imageUrl}
                          alt={item.productName}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-foreground">
                        {item.productName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.variantTitle} · SKU {item.sku} · Qty {item.quantity}{' '}
                        × {formatInrFromPaise(item.unitPricePaise)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums">
                      {formatInrFromPaise(item.lineTotalPaise)}
                    </span>
                  </li>
                ))}
              </ul>

              <Separator />

              <div className="ml-auto max-w-xs space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="tabular-nums">
                    {formatInrFromPaise(order.subtotalPaise)}
                  </span>
                </div>
                {order.discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="tabular-nums">
                      -{formatInrFromPaise(order.discountPaise)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shipping</span>
                  <span className="tabular-nums">
                    {order.shippingPaise === 0
                      ? 'FREE'
                      : formatInrFromPaise(order.shippingPaise)}
                  </span>
                </div>
                {order.codFeePaise > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">COD Fee</span>
                    <span className="tabular-nums">
                      {formatInrFromPaise(order.codFeePaise)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>GST Included</span>
                  <span className="tabular-nums">
                    {formatInrFromPaise(order.taxIncludedPaise)}
                  </span>
                </div>
                <Separator />
                <div className="flex justify-between text-base font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">
                    {formatInrFromPaise(order.totalPaise)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Payment Attempts & Refunds */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-serif text-xl">
                <CreditCard className="size-5 text-primary" />
                Payment Attempts &amp; Refunds
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Attempts ({order.payments.length})
                </p>
                {order.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
                  >
                    <div>
                      <p className="font-medium">
                        Attempt #{p.attemptNumber} ·{' '}
                        <span className="uppercase">{p.provider}</span>
                        {p.methodDetail ? ` (${p.methodDetail})` : ''}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {p.razorpayOrderId ?? 'COD'}
                        {p.razorpayPaymentId ? ` · ${p.razorpayPaymentId}` : ''}
                      </p>
                      {p.failureReason && (
                        <p className="text-xs text-destructive">
                          {p.failureCode ? `${p.failureCode}: ` : ''}
                          {p.failureReason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold tabular-nums">
                        {formatInrFromPaise(p.amountPaise)}
                      </span>
                      <StatusBadge status={p.status} />
                    </div>
                  </div>
                ))}
              </div>

              {order.refunds.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Refunds ({order.refunds.length})
                  </p>
                  {order.refunds.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
                    >
                      <div>
                        <p className="font-medium">{r.reason}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {r.razorpayRefundId ?? r.id}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold tabular-nums">
                          {formatInrFromPaise(r.amountPaise)}
                        </span>
                        <StatusBadge status={r.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Status History */}
          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl">
                Order Timeline
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-3">
                {order.timeline.map((event) => (
                  <li key={event.id} className="flex gap-3 text-sm">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                    <div>
                      <p className="font-medium capitalize text-foreground">
                        {event.toStatus.replaceAll('_', ' ')}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(event.createdAt).toLocaleString('en-IN')}
                        {event.note ? ` · ${event.note}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Action Workflows */}
        <div className="lg:col-span-5">
          <AdminOrderActionsClient
            orderId={order.id}
            status={order.status}
            paymentMethod={order.paymentMethod}
            paymentStatus={order.paymentStatus}
            totalPaise={order.totalPaise}
            refundableRemainingPaise={refundableRemainingPaise}
            currentCarrier={order.shipment?.carrierName ?? order.trackingCarrier}
            currentTrackingNumber={
              order.shipment?.trackingNumber ?? order.trackingNumber
            }
            currentTrackingUrl={order.shipment?.trackingUrl ?? null}
          />
        </div>
      </div>
    </div>
  );
}
