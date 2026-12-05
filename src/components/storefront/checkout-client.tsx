'use client';

import { useState, useTransition } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  Plus,
  Tag,
  X,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/shared/empty-state';
import { FormField } from '@/components/shared/form-field';
import { useCart } from '@/components/storefront/cart-provider';
import { RazorpayPaymentPanel } from '@/components/storefront/razorpay-payment-panel';
import { formatInrFromPaise } from '@/lib/money';
import { toTelHref } from '@/lib/utils';
import { upsertAddressAction } from '@/modules/auth/actions';
import { addressSchema } from '@/modules/auth/schema';
import type { CustomerAddress } from '@/modules/auth/types';
import { placeOrderAction } from '@/modules/checkout/actions';
import type {
  CheckoutPreview,
  PlaceOrderResult,
} from '@/modules/checkout/types';

type AddressInputValues = z.input<typeof addressSchema>;

export function CheckoutClient({ preview }: { preview: CheckoutPreview }) {
  const router = useRouter();
  const { applyCoupon, removeCoupon } = useCart();
  const [addresses, setAddresses] = useState<CustomerAddress[]>(
    preview.addresses,
  );
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    preview.addresses.find((a) => a.isDefault)?.id ??
      preview.addresses[0]?.id ??
      '',
  );
  const [showNewAddressForm, setShowNewAddressForm] = useState(
    preview.addresses.length === 0,
  );
  const [paymentMethod, setPaymentMethod] = useState<'razorpay' | 'cod'>(
    preview.settings.codEnabled ? 'cod' : 'razorpay',
  );
  const [notes, setNotes] = useState('');
  const [couponInput, setCouponInput] = useState(
    preview.cart.appliedCouponCode ?? '',
  );
  const [couponFeedback, setCouponFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isApplyingCoupon, startCouponTransition] = useTransition();
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [addressNotice, setAddressNotice] = useState<string | null>(null);
  const [pendingRazorpayOrder, setPendingRazorpayOrder] =
    useState<PlaceOrderResult | null>(null);
  const [isPlacing, startPlaceTransition] = useTransition();
  const [isSavingAddress, startAddressTransition] = useTransition();

  const form = useForm<AddressInputValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      label: 'Home',
      recipientName: '',
      phone: '',
      line1: '',
      line2: '',
      landmark: '',
      city: '',
      state: '',
      postalCode: '',
      isDefault: preview.addresses.length === 0,
    },
  });

  const { cart, settings } = preview;

  if (cart.items.length === 0 && !pendingRazorpayOrder) {
    return (
      <EmptyState
        title="No items ready for checkout"
        description="Add items to your shopping cart before opening checkout."
        action={
          <Button asChild>
            <Link href="/products">Shop Products</Link>
          </Button>
        }
      />
    );
  }

  const codFeePaise = paymentMethod === 'cod' ? settings.codFeePaise : 0;
  const totalPaise = Math.max(
    0,
    cart.subtotalPaise -
      cart.estimatedDiscountPaise +
      cart.shippingPaise +
      codFeePaise,
  );
  const codAllowed =
    settings.codEnabled && totalPaise <= settings.codMaxOrderPaise;

  function handleSaveAddress(values: AddressInputValues) {
    setCheckoutError(null);
    setAddressNotice(null);
    startAddressTransition(async () => {
      const result = await upsertAddressAction(values);
      if (!result.success) {
        setCheckoutError(result.error.message);
        return;
      }

      const created: CustomerAddress = {
        id: result.data.id,
        userId: '',
        label: values.label,
        recipientName: values.recipientName,
        phone: values.phone,
        line1: values.line1,
        line2: values.line2 || null,
        landmark: values.landmark || null,
        city: values.city,
        state: values.state,
        postalCode: values.postalCode,
        country: 'IN',
        isDefault: Boolean(values.isDefault),
      };

      setAddresses((prev) => [created, ...prev]);
      setSelectedAddressId(created.id);
      setShowNewAddressForm(false);
      setAddressNotice('Delivery address saved and selected.');
      form.reset();
    });
  }

  function handleApplyCoupon() {
    const trimmed = couponInput.trim().toUpperCase();
    if (!trimmed) {
      setCouponFeedback({ ok: false, message: 'Enter a coupon code first.' });
      return;
    }
    setCouponFeedback(null);
    startCouponTransition(async () => {
      const res = await applyCoupon(trimmed);
      setCouponFeedback(res);
      if (res.ok) {
        setCouponInput(trimmed);
        router.refresh();
      }
    });
  }

  function handleRemoveCoupon() {
    setCouponFeedback(null);
    startCouponTransition(async () => {
      await removeCoupon();
      setCouponInput('');
      router.refresh();
    });
  }

  function handlePlaceOrder() {
    setCheckoutError(null);
    if (!selectedAddressId) {
      setCheckoutError('Please select or create a delivery address first.');
      return;
    }
    if (paymentMethod === 'razorpay' && !preview.razorpayConfigured) {
      setCheckoutError(
        'Razorpay API keys are not configured in .env.local — please select Cash on Delivery.',
      );
      return;
    }
    if (paymentMethod === 'cod' && !codAllowed) {
      setCheckoutError(
        `Cash on Delivery is unavailable for this order (limit ${formatInrFromPaise(settings.codMaxOrderPaise)}).`,
      );
      return;
    }

    startPlaceTransition(async () => {
      const result = await placeOrderAction({
        addressId: selectedAddressId,
        paymentMethod,
        couponCode: cart.appliedCouponCode ?? undefined,
        customerNotes: notes || undefined,
        idempotencyKey,
      });

      if (!result.success) {
        setIdempotencyKey(crypto.randomUUID());
        setCheckoutError(result.error.message);
        return;
      }

      if (result.data.paymentMethod === 'cod') {
        router.push(`/account/orders/${result.data.orderId}`);
        router.refresh();
        return;
      }

      setPendingRazorpayOrder(result.data);
    });
  }

  if (pendingRazorpayOrder) {
    return (
      <RazorpayPaymentPanel
        orderId={pendingRazorpayOrder.orderId}
        orderNumber={pendingRazorpayOrder.orderNumber}
        totalPaise={pendingRazorpayOrder.totalPaise}
        reservationExpiresAt={pendingRazorpayOrder.reservationExpiresAt}
        initialRazorpayOrder={pendingRazorpayOrder.razorpay}
      />
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <div className="min-w-0 space-y-6 lg:col-span-7">
        {checkoutError && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle>Checkout Error</AlertTitle>
            <AlertDescription className="text-xs">
              {checkoutError}
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="font-serif text-xl">
                1. Delivery Address
              </CardTitle>
              <CardDescription>
                Choose a saved address or add a new Indian delivery address.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowNewAddressForm((v) => !v)}
            >
              <Plus className="size-4" />
              {showNewAddressForm ? 'Cancel' : 'Add New'}
            </Button>
          </CardHeader>

          <CardContent className="space-y-4">
            {addressNotice && (
              <Alert className="border-emerald-500/40 bg-emerald-500/5 text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="size-4" />
                <AlertDescription className="text-xs">
                  {addressNotice}
                </AlertDescription>
              </Alert>
            )}

            {addresses.length > 0 && (
              <RadioGroup
                value={selectedAddressId}
                onValueChange={setSelectedAddressId}
                className="space-y-3"
              >
                {addresses.map((addr) => (
                  <label
                    key={addr.id}
                    htmlFor={`checkout-${addr.id}`}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-4 transition-colors has-[button[data-state=checked]]:border-primary has-[button[data-state=checked]]:bg-primary/5"
                  >
                    <RadioGroupItem
                      value={addr.id}
                      id={`checkout-${addr.id}`}
                      className="mt-1"
                    />
                    <div className="min-w-0 flex-1 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">
                          {addr.recipientName}
                        </span>
                        <Badge variant="secondary">{addr.label}</Badge>
                        {addr.isDefault && <Badge variant="outline">Default</Badge>}
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ''}
                      </p>
                      <p className="text-muted-foreground">
                        {addr.city}, {addr.state} - {addr.postalCode}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Phone:{' '}
                        <a
                          href={toTelHref(addr.phone)}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:text-primary hover:underline"
                        >
                          {addr.phone}
                        </a>
                      </p>
                    </div>
                  </label>
                ))}
              </RadioGroup>
            )}

            {showNewAddressForm && (
              <form
                onSubmit={form.handleSubmit(handleSaveAddress)}
                className="space-y-4 rounded-xl border border-dashed border-border bg-secondary/25 p-4"
                noValidate
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <MapPin className="size-4 text-primary" />
                  <span>New Delivery Address</span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    id="chk-label"
                    label="Address Label"
                    required
                    error={form.formState.errors.label?.message}
                  >
                    <Input id="chk-label" {...form.register('label')} />
                  </FormField>
                  <FormField
                    id="chk-recipient"
                    label="Recipient Name"
                    required
                    error={form.formState.errors.recipientName?.message}
                  >
                    <Input
                      id="chk-recipient"
                      {...form.register('recipientName')}
                    />
                  </FormField>
                  <FormField
                    id="chk-phone"
                    label="Mobile Number"
                    required
                    error={form.formState.errors.phone?.message}
                  >
                    <Input
                      id="chk-phone"
                      placeholder="9845012345"
                      {...form.register('phone')}
                    />
                  </FormField>
                  <FormField
                    id="chk-pin"
                    label="PIN Code"
                    required
                    error={form.formState.errors.postalCode?.message}
                  >
                    <Input
                      id="chk-pin"
                      placeholder="560003"
                      {...form.register('postalCode')}
                    />
                  </FormField>
                </div>
                <FormField
                  id="chk-line1"
                  label="Address Line 1"
                  required
                  error={form.formState.errors.line1?.message}
                >
                  <Input
                    id="chk-line1"
                    placeholder="House / Flat No., Building, Street"
                    {...form.register('line1')}
                  />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    id="chk-city"
                    label="City"
                    required
                    error={form.formState.errors.city?.message}
                  >
                    <Input id="chk-city" {...form.register('city')} />
                  </FormField>
                  <FormField
                    id="chk-state"
                    label="State"
                    required
                    error={form.formState.errors.state?.message}
                  >
                    <Input id="chk-state" {...form.register('state')} />
                  </FormField>
                </div>
                <Button type="submit" size="sm" disabled={isSavingAddress}>
                  {isSavingAddress ? 'Saving...' : 'Save & Use Address'}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-xl">
              2. Payment Method
            </CardTitle>
            <CardDescription>
              Pay securely via Razorpay or choose Cash on Delivery.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <RadioGroup
              value={paymentMethod}
              onValueChange={(value) =>
                setPaymentMethod(value as 'razorpay' | 'cod')
              }
              className="space-y-3"
            >
              <label
                htmlFor="pay-razorpay"
                className={`flex items-start gap-3 rounded-xl border border-border bg-card p-4 has-[button[data-state=checked]]:border-primary has-[button[data-state=checked]]:bg-primary/5 ${
                  preview.razorpayConfigured
                    ? 'cursor-pointer'
                    : 'cursor-not-allowed opacity-65'
                }`}
              >
                <RadioGroupItem
                  value="razorpay"
                  id="pay-razorpay"
                  disabled={!preview.razorpayConfigured}
                  className="mt-1"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 font-semibold text-foreground">
                    <CreditCard className="size-4 text-primary" />
                    <span>Razorpay Online (UPI, Cards, Netbanking)</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {preview.razorpayConfigured ? (
                      <>
                        Reserves inventory atomically for{' '}
                        {settings.reservationTtlMinutes} minutes until payment is
                        verified.
                      </>
                    ) : (
                      <span className="text-amber-700">
                        Razorpay API keys are not configured in .env.local —
                        please select Cash on Delivery.
                      </span>
                    )}
                  </p>
                </div>
              </label>

              <label
                htmlFor="pay-cod"
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-4 has-[button[data-state=checked]]:border-primary has-[button[data-state=checked]]:bg-primary/5"
              >
                <RadioGroupItem
                  value="cod"
                  id="pay-cod"
                  disabled={!codAllowed}
                  className="mt-1"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 font-semibold text-foreground">
                    <Banknote className="size-4 text-primary" />
                    <span>Cash on Delivery (COD)</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {codAllowed
                      ? 'Pay in cash or UPI upon delivery.'
                      : `COD is available up to ${formatInrFromPaise(settings.codMaxOrderPaise)}.`}
                  </p>
                </div>
              </label>
            </RadioGroup>

            <div className="space-y-1.5 pt-2">
              <Label htmlFor="checkout-notes">Order Instructions (Optional)</Label>
              <Textarea
                id="checkout-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any delivery timing preference or gate instructions..."
                rows={3}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="min-w-0 lg:col-span-5">
        <Card className="sticky top-32">
          <CardHeader>
            <CardTitle className="font-serif text-xl">
              Order Review ({cart.items.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-3">
              {cart.items.map((item) => (
                <li
                  key={item.variantId}
                  className="flex items-center gap-3 text-sm"
                >
                  <div className="relative size-12 shrink-0 overflow-hidden rounded-md bg-secondary/40">
                    <Image
                      src={item.imageUrl}
                      alt={item.productName}
                      fill
                      sizes="48px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">
                      {item.productName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.variantTitle} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-medium tabular-nums">
                    {formatInrFromPaise(item.lineTotalPaise)}
                  </span>
                </li>
              ))}
            </ul>

            <Separator />

            <div className="space-y-2">
              <Label
                htmlFor="checkout-coupon"
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <Tag className="size-3.5" />
                Coupon Code
              </Label>
              {cart.appliedCouponCode ? (
                <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <span className="font-semibold">
                    Applied: {cart.appliedCouponCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    disabled={isApplyingCoupon}
                    className="inline-flex items-center gap-1 font-medium text-emerald-900 hover:underline disabled:opacity-50"
                  >
                    <X className="size-3.5" />
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Input
                    id="checkout-coupon"
                    value={couponInput}
                    onChange={(e) =>
                      setCouponInput(e.target.value.toUpperCase())
                    }
                    placeholder="e.g. WELCOME10"
                    className="h-9 text-xs uppercase"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isApplyingCoupon}
                    onClick={handleApplyCoupon}
                  >
                    {isApplyingCoupon ? 'Applying...' : 'Apply'}
                  </Button>
                </div>
              )}
              {couponFeedback && (
                <p
                  className={`text-xs ${
                    couponFeedback.ok
                      ? 'text-emerald-700'
                      : 'text-destructive'
                  }`}
                >
                  {couponFeedback.message}
                </p>
              )}
            </div>

            <Separator />

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal (incl. GST)</span>
                <span className="tabular-nums">
                  {formatInrFromPaise(cart.subtotalPaise)}
                </span>
              </div>
              {cart.estimatedDiscountPaise > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Coupon ({cart.appliedCouponCode})</span>
                  <span className="tabular-nums">
                    -{formatInrFromPaise(cart.estimatedDiscountPaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Delivery Fee</span>
                <span className="tabular-nums">
                  {cart.shippingPaise === 0
                    ? 'FREE'
                    : formatInrFromPaise(cart.shippingPaise)}
                </span>
              </div>
              {codFeePaise > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">COD Fee</span>
                  <span className="tabular-nums">
                    {formatInrFromPaise(codFeePaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
                <span>Payable Total</span>
                <span className="tabular-nums">
                  {formatInrFromPaise(totalPaise)}
                </span>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex-col gap-3">
            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={
                isPlacing ||
                !selectedAddressId ||
                (paymentMethod === 'razorpay' && !preview.razorpayConfigured) ||
                (paymentMethod === 'cod' && !codAllowed)
              }
              onClick={handlePlaceOrder}
            >
              <Lock className="size-4" />
              {isPlacing
                ? 'Creating Order...'
                : paymentMethod === 'razorpay'
                  ? `Reserve Stock & Pay ${formatInrFromPaise(totalPaise)}`
                  : `Place COD Order (${formatInrFromPaise(totalPaise)})`}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              All prices, coupons, and stock are verified atomically on the
              server.
            </p>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
