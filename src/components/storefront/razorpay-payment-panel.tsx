'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { formatInrFromPaise } from '@/lib/money';
import {
  recordPaymentFailureAction,
  retryRazorpayPaymentAction,
  verifyRazorpayPaymentAction,
} from '@/modules/payments/actions';

interface RazorpayCheckoutSuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutFailure {
  error?: {
    code?: string;
    description?: string;
    metadata?: {
      order_id?: string;
      payment_id?: string;
    };
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (
    event: 'payment.failed',
    handler: (response: RazorpayCheckoutFailure) => void,
  ) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

export interface RazorpayPaymentPanelProps {
  orderId: string;
  orderNumber: string;
  totalPaise: number;
  reservationExpiresAt?: string | null;
  initialRazorpayOrder?: {
    orderId: string;
    keyId: string;
    amountPaise: number;
    currency: 'INR';
  } | null;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  /** Render compact card variant when embedded inside Order Detail page */
  showViewOrderLink?: boolean;
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  const existing = document.querySelector<HTMLScriptElement>(
    'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
  );
  if (existing) {
    return new Promise((resolve) => {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
    });
  }

  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function RazorpayPaymentPanel({
  orderId,
  orderNumber,
  totalPaise,
  reservationExpiresAt,
  initialRazorpayOrder = null,
  customerName,
  customerEmail,
  customerPhone,
  showViewOrderLink = true,
}: RazorpayPaymentPanelProps) {
  const router = useRouter();
  const [activeRazorpayOrder, setActiveRazorpayOrder] = useState(
    initialRazorpayOrder,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [verifiedState, setVerifiedState] = useState<{
    paid: boolean;
    needsRefund?: boolean;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  function openRazorpayModal(gatewayOrder: {
    orderId: string;
    keyId: string;
    amountPaise: number;
    currency: 'INR';
  }) {
    if (!window.Razorpay) {
      setErrorMessage(
        'Unable to load Razorpay Checkout. Please check your connection and try again.',
      );
      return;
    }

    const rzp = new window.Razorpay({
      key: gatewayOrder.keyId,
      amount: gatewayOrder.amountPaise,
      currency: gatewayOrder.currency,
      name: 'Thuljaiah Stores',
      description: `Order ${orderNumber}`,
      order_id: gatewayOrder.orderId,
      prefill: {
        name: customerName ?? undefined,
        email: customerEmail ?? undefined,
        contact: customerPhone ?? undefined,
      },
      notes: {
        order_id: orderId,
        order_number: orderNumber,
      },
      theme: {
        color: '#8b2e16',
      },
      modal: {
        ondismiss: () => {
          setStatusNote(
            'Payment window closed before completion. You can retry payment while your reservation holds.',
          );
        },
      },
      handler: (response: RazorpayCheckoutSuccess) => {
        setStatusNote('Verifying payment signature with server...');
        setErrorMessage(null);

        startTransition(async () => {
          const verification = await verifyRazorpayPaymentAction({
            orderId,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });

          if (!verification.success) {
            setStatusNote(null);
            setErrorMessage(verification.error.message);
            return;
          }

          if (verification.data.needsRefund) {
            setStatusNote(null);
            setVerifiedState({ paid: false, needsRefund: true });
            setErrorMessage(
              'Your reservation expired before payment settled. Your payment has been flagged for automatic/admin refund.',
            );
            router.refresh();
            return;
          }

          setVerifiedState({ paid: true });
          setStatusNote('Payment confirmed on server. Redirecting to order...');
          router.push(`/account/orders/${orderId}`);
          router.refresh();
        });
      },
    });

    rzp.on('payment.failed', (failure: RazorpayCheckoutFailure) => {
      const code = failure.error?.code;
      const description =
        failure.error?.description ?? 'Payment was declined by the bank or UPI app.';
      const failedOrderId =
        failure.error?.metadata?.order_id ?? gatewayOrder.orderId;
      const failedPaymentId = failure.error?.metadata?.payment_id;

      setStatusNote(null);
      setErrorMessage(description);
      // Force the next attempt to issue a fresh Razorpay order via retryRazorpayPaymentAction.
      setActiveRazorpayOrder(null);

      startTransition(async () => {
        await recordPaymentFailureAction({
          orderId,
          razorpayOrderId: failedOrderId,
          razorpayPaymentId: failedPaymentId,
          failureCode: code,
          failureReason: description,
        });
        router.refresh();
      });
    });

    rzp.open();
  }

  function handlePayNow(forceRetryAttempt = false) {
    setErrorMessage(null);
    setStatusNote(null);

    startTransition(async () => {
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded) {
        setErrorMessage(
          'Could not load Razorpay Checkout SDK. Please disable content blockers for checkout.razorpay.com and retry.',
        );
        return;
      }

      if (!forceRetryAttempt && activeRazorpayOrder) {
        openRazorpayModal(activeRazorpayOrder);
        return;
      }

      const retryRes = await retryRazorpayPaymentAction({ orderId });
      if (!retryRes.success) {
        setErrorMessage(retryRes.error.message);
        return;
      }

      const nextGatewayOrder = {
        orderId: retryRes.data.razorpayOrderId,
        keyId: retryRes.data.keyId,
        amountPaise: retryRes.data.amountPaise,
        currency: retryRes.data.currency,
      };
      setActiveRazorpayOrder(nextGatewayOrder);
      openRazorpayModal(nextGatewayOrder);
    });
  }

  return (
    <Card className="mx-auto max-w-xl border-primary/25">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-serif text-2xl">
          <CreditCard className="size-5 text-primary" />
          {verifiedState?.paid
            ? 'Payment Confirmed'
            : 'Complete Razorpay Payment'}
        </CardTitle>
        <CardDescription>
          Order{' '}
          <span className="font-mono font-semibold text-foreground">
            {orderNumber}
          </span>{' '}
          has reserved stock atomically while awaiting server-verified payment.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 text-sm">
        <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/35 p-4">
          <span className="text-muted-foreground">Verified Payable Total</span>
          <span className="text-lg font-semibold tabular-nums text-foreground">
            {formatInrFromPaise(totalPaise)}
          </span>
        </div>

        {reservationExpiresAt && !verifiedState?.paid && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Clock className="size-4 shrink-0 text-primary" />
            Stock hold expires at{' '}
            {new Date(reservationExpiresAt).toLocaleTimeString('en-IN')}
          </p>
        )}

        {activeRazorpayOrder && (
          <p className="font-mono text-xs text-muted-foreground">
            Razorpay Order ID: {activeRazorpayOrder.orderId}
          </p>
        )}

        {statusNote && (
          <Alert>
            <CheckCircle2 className="size-4 text-emerald-700" />
            <AlertTitle>Payment Status</AlertTitle>
            <AlertDescription className="text-xs">{statusNote}</AlertDescription>
          </Alert>
        )}

        {errorMessage && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle>Payment Attention Needed</AlertTitle>
            <AlertDescription className="text-xs">{errorMessage}</AlertDescription>
          </Alert>
        )}

        <div className="flex items-start gap-2 rounded-md border border-border/70 bg-muted/40 p-3 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            Orders are confirmed only after cryptographic HMAC-SHA256 verification
            against Razorpay on our server.
          </span>
        </div>
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-3">
        {showViewOrderLink && (
          <Button variant="outline" asChild disabled={isPending}>
            <Link href={`/account/orders/${orderId}`}>View Order Status</Link>
          </Button>
        )}

        {!verifiedState?.paid && (
          <div className="ml-auto flex flex-wrap gap-2">
            {activeRazorpayOrder ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isPending}
                  onClick={() => handlePayNow(true)}
                >
                  <RefreshCw className="size-3.5" />
                  New Attempt
                </Button>
                <Button
                  type="button"
                  disabled={isPending}
                  onClick={() => handlePayNow(false)}
                >
                  {isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CreditCard className="size-4" />
                  )}
                  Pay {formatInrFromPaise(totalPaise)} Now
                </Button>
              </>
            ) : (
              <Button
                type="button"
                disabled={isPending}
                onClick={() => handlePayNow(true)}
              >
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                Retry Payment
              </Button>
            )}
          </div>
        )}
      </CardFooter>
    </Card>
  );
}
