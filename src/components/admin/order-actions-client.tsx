'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  CreditCard,
  Loader2,
  RotateCcw,
  Truck,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { FormField } from '@/components/shared/form-field';
import { formatInrFromPaise } from '@/lib/money';
import {
  cancelAdminOrderAction,
  markCodPaymentCollectedAction,
  updateAdminOrderStatusAction,
} from '@/modules/admin/actions';
import { initiateRefundAction } from '@/modules/payments/actions';

interface AdminOrderActionsProps {
  orderId: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  totalPaise: number;
  refundableRemainingPaise: number;
  currentCarrier: string | null;
  currentTrackingNumber: string | null;
  currentTrackingUrl: string | null;
}

function getNextFulfillmentTarget(
  status: string,
): { toStatus: 'packed' | 'shipped' | 'delivered'; label: string } | null {
  if (status === 'confirmed') {
    return { toStatus: 'packed', label: 'Mark as Packed' };
  }
  if (status === 'packed') {
    return { toStatus: 'shipped', label: 'Mark as Dispatched / Shipped' };
  }
  if (status === 'shipped') {
    return { toStatus: 'delivered', label: 'Mark as Delivered' };
  }
  return null;
}

export function AdminOrderActionsClient({
  orderId,
  status,
  paymentMethod,
  paymentStatus,
  refundableRemainingPaise,
  currentCarrier,
  currentTrackingNumber,
  currentTrackingUrl,
}: AdminOrderActionsProps) {
  const router = useRouter();
  const [carrierName, setCarrierName] = useState(currentCarrier ?? '');
  const [trackingNumber, setTrackingNumber] = useState(
    currentTrackingNumber ?? '',
  );
  const [trackingUrl, setTrackingUrl] = useState(currentTrackingUrl ?? '');
  const [statusNote, setStatusNote] = useState('');

  const [cancelReason, setCancelReason] = useState('');

  const [refundRupees, setRefundRupees] = useState(
    refundableRemainingPaise > 0
      ? (refundableRemainingPaise / 100).toFixed(2)
      : '0',
  );
  const [refundReason, setRefundReason] = useState('');
  const [restockItems, setRestockItems] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const nextTarget = getNextFulfillmentTarget(status);
  const canCancel = ['pending_payment', 'confirmed', 'packed'].includes(status);
  const canCollectCod =
    paymentMethod === 'cod' &&
    paymentStatus === 'cod_pending' &&
    status !== 'cancelled' &&
    status !== 'expired';
  const canRefund =
    paymentMethod === 'razorpay' && refundableRemainingPaise > 0;

  function handleStatusAdvance(e: React.FormEvent) {
    e.preventDefault();
    if (!nextTarget) return;
    setNotice(null);
    setErrorMsg(null);

    startTransition(async () => {
      const res = await updateAdminOrderStatusAction({
        orderId,
        toStatus: nextTarget.toStatus,
        carrierName: carrierName.trim() || undefined,
        trackingNumber: trackingNumber.trim() || undefined,
        trackingUrl: trackingUrl.trim() || undefined,
        note: statusNote.trim() || undefined,
      });

      if (!res.success) {
        setErrorMsg(res.error.message);
        return;
      }

      setNotice(res.message ?? `Order updated to ${res.data.status}.`);
      setStatusNote('');
      router.refresh();
    });
  }

  function handleMarkCodCollected() {
    setNotice(null);
    setErrorMsg(null);

    startTransition(async () => {
      const res = await markCodPaymentCollectedAction({ orderId });
      if (!res.success) {
        setErrorMsg(res.error.message);
        return;
      }
      setNotice('COD payment marked as collected.');
      router.refresh();
    });
  }

  async function executeCancelOrder() {
    setNotice(null);
    setErrorMsg(null);
    if (cancelReason.trim().length < 3) {
      setErrorMsg('Please enter a cancellation reason (at least 3 characters).');
      return;
    }

    await new Promise<void>((resolve) => {
      startTransition(async () => {
        const res = await cancelAdminOrderAction({
          orderId,
          reason: cancelReason,
        });
        if (!res.success) {
          setErrorMsg(res.error.message);
          resolve();
          return;
        }
        setNotice('Order cancelled and stock released/returned atomically.');
        setCancelReason('');
        router.refresh();
        resolve();
      });
    });
  }

  function handleInitiateRefund(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);

    const parsedRupees = Number(refundRupees);
    const amountPaise = Math.round(parsedRupees * 100);
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
      setErrorMsg('Enter a valid refund amount in INR.');
      return;
    }

    startTransition(async () => {
      const res = await initiateRefundAction({
        orderId,
        amountPaise,
        reason: refundReason,
        restockItems,
      });

      if (!res.success) {
        setErrorMsg(res.error.message);
        return;
      }

      setNotice(
        `Refund ${res.data.razorpayRefundId ?? res.data.refundId} initiated (${res.data.status}).`,
      );
      setRefundReason('');
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {notice && (
        <Alert>
          <CheckCircle2 className="size-4 text-emerald-700" />
          <AlertDescription className="text-xs">{notice}</AlertDescription>
        </Alert>
      )}
      {errorMsg && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs">{errorMsg}</AlertDescription>
        </Alert>
      )}

      {nextTarget && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Truck className="size-4 text-primary" />
              Fulfillment & Dispatch Progression
            </CardTitle>
            <CardDescription>
              Advance status strictly through confirmed → packed → shipped → delivered.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleStatusAdvance} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Carrier Name" id="carrierName">
                  <Input
                    id="carrierName"
                    placeholder="e.g. Delhivery, BlueDart, Local"
                    value={carrierName}
                    onChange={(e) => setCarrierName(e.target.value)}
                  />
                </FormField>
                <FormField label="Tracking Reference" id="trackingNumber">
                  <Input
                    id="trackingNumber"
                    placeholder="AWB / Tracking ID"
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField label="Tracking URL (optional)" id="trackingUrl">
                <Input
                  id="trackingUrl"
                  placeholder="https://..."
                  value={trackingUrl}
                  onChange={(e) => setTrackingUrl(e.target.value)}
                />
              </FormField>
              <FormField label="Internal / Timeline Note" id="statusNote">
                <Input
                  id="statusNote"
                  placeholder="Optional dispatch note visible on timeline"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                />
              </FormField>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="size-4 animate-spin" />}
                {nextTarget.label}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {canCollectCod && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CreditCard className="size-4 text-primary" />
              Cash on Delivery Collection
            </CardTitle>
            <CardDescription>
              Record cash/UPI collection once delivery settlement is confirmed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={handleMarkCodCollected}
            >
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Mark COD Payment Collected
            </Button>
          </CardContent>
        </Card>
      )}

      {canRefund && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <RotateCcw className="size-4 text-primary" />
              Razorpay Refund Workflow
            </CardTitle>
            <CardDescription>
              Remaining refundable balance:{' '}
              <strong className="text-foreground">
                {formatInrFromPaise(refundableRemainingPaise)}
              </strong>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleInitiateRefund} className="space-y-3">
              <FormField label="Refund Amount (INR)" id="refundRupees">
                <Input
                  id="refundRupees"
                  type="number"
                  step="0.01"
                  min="1"
                  max={(refundableRemainingPaise / 100).toFixed(2)}
                  value={refundRupees}
                  onChange={(e) => setRefundRupees(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Refund Reason" id="refundReason">
                <Textarea
                  id="refundReason"
                  rows={2}
                  placeholder="Reason recorded in audit log & refunds ledger"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  required
                />
              </FormField>
              <div className="flex items-center gap-2">
                <input
                  id="restockItems"
                  type="checkbox"
                  checked={restockItems}
                  onChange={(e) => setRestockItems(e.target.checked)}
                  className="size-4 rounded border-input accent-primary"
                />
                <Label htmlFor="restockItems" className="text-xs font-normal">
                  Mark as physical item return / restock workflow
                </Label>
              </div>
              <Button type="submit" variant="secondary" disabled={isPending}>
                {isPending && <Loader2 className="size-4 animate-spin" />}
                Initiate Razorpay Refund
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {canCancel && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-destructive">
              <Ban className="size-4" />
              Cancel Order
            </CardTitle>
            <CardDescription>
              Atomically releases reserved stock (if pending) or returns deducted stock (if confirmed/packed).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <FormField label="Cancellation Reason" id="cancelReason">
                <Input
                  id="cancelReason"
                  placeholder="e.g. Customer requested cancellation before dispatch"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  required
                />
              </FormField>
              <ConfirmDialog
                trigger={
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={isPending || cancelReason.trim().length < 3}
                  >
                    {isPending && <Loader2 className="size-4 animate-spin" />}
                    Cancel Order &amp; Restore Stock
                  </Button>
                }
                title="Confirm Order Cancellation"
                description="This marks the order cancelled, writes an audit record, and atomically releases reserved stock or returns deducted stock."
                confirmLabel="Yes, Cancel Order"
                isPending={isPending}
                onConfirm={executeCancelOrder}
              />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
