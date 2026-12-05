'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Info,
  ShoppingBag,
  X,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { EmptyState } from '@/components/shared/empty-state';
import { CartItemRow } from '@/components/storefront/cart-item-row';
import { useCart } from '@/components/storefront/cart-provider';
import { formatInrFromPaise } from '@/lib/money';

export function CartPageClient() {
  const {
    cart,
    items,
    isUpdating,
    cartError,
    updateQuantity,
    removeItem,
    applyCoupon,
    removeCoupon,
    subtotalPaise,
    shippingPaise,
    freeShippingRemainingPaise,
  } = useCart();

  const [couponInput, setCouponInput] = useState('');
  const [couponNotice, setCouponNotice] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isApplyingCoupon, startCouponTransition] = useTransition();

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<ShoppingBag className="size-6" />}
        title="Your shopping cart is empty"
        description="Browse our Puja, Kirana, and Ayurvedic collections to add items."
        action={
          <Button asChild>
            <Link href="/products">Explore Products</Link>
          </Button>
        }
      />
    );
  }

  const grandTotalPaise = Math.max(
    0,
    subtotalPaise - cart.estimatedDiscountPaise + shippingPaise,
  );

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <div className="min-w-0 space-y-4 lg:col-span-8">
        {cartError && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertDescription className="text-xs">{cartError}</AlertDescription>
          </Alert>
        )}

        {cart.warnings.map((warning) => (
          <Alert key={warning} variant="destructive">
            <AlertCircle className="size-4" />
            <AlertDescription className="text-xs">{warning}</AlertDescription>
          </Alert>
        ))}

        {items.map((item) => (
          <CartItemRow
            key={item.variantId}
            item={item}
            disabled={isUpdating}
            onUpdateQuantity={updateQuantity}
            onRemove={removeItem}
          />
        ))}
      </div>

      <div className="min-w-0 lg:col-span-4">
        <Card className="sticky top-32">
          <CardHeader>
            <CardTitle className="font-serif text-xl">Order Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {cart.appliedCouponCode ? (
              <div className="flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                <div>
                  <Badge variant="secondary" className="mr-2 font-mono">
                    {cart.appliedCouponCode}
                  </Badge>
                  <span>Saved {formatInrFromPaise(cart.estimatedDiscountPaise)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void removeCoupon()}
                  aria-label="Remove coupon"
                  className="text-emerald-900 hover:opacity-75"
                >
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!couponInput.trim()) {
                    setCouponNotice({
                      ok: false,
                      message: 'Enter a coupon code first.',
                    });
                    return;
                  }
                  startCouponTransition(async () => {
                    const res = await applyCoupon(couponInput);
                    setCouponNotice(res);
                    if (res.ok) setCouponInput('');
                  });
                }}
                className="space-y-2"
              >
                <div className="flex gap-2">
                  <Input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Coupon code (e.g. WELCOME10)"
                    aria-label="Coupon code"
                  />
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={isApplyingCoupon}
                  >
                    Apply
                  </Button>
                </div>
                {couponNotice && (
                  <p
                    className={`text-xs ${couponNotice.ok ? 'text-emerald-700' : 'text-destructive'}`}
                  >
                    {couponNotice.message}
                  </p>
                )}
              </form>
            )}

            <Separator />

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal (incl. GST)</span>
                <span className="font-medium tabular-nums">
                  {formatInrFromPaise(subtotalPaise)}
                </span>
              </div>
              {cart.savingsPaise > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>MRP Savings</span>
                  <span className="font-medium tabular-nums">
                    -{formatInrFromPaise(cart.savingsPaise)}
                  </span>
                </div>
              )}
              {cart.estimatedDiscountPaise > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Coupon Discount</span>
                  <span className="font-medium tabular-nums">
                    -{formatInrFromPaise(cart.estimatedDiscountPaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Delivery</span>
                <span className="font-medium tabular-nums">
                  {shippingPaise === 0 ? 'FREE' : formatInrFromPaise(shippingPaise)}
                </span>
              </div>
              {freeShippingRemainingPaise > 0 && (
                <p className="text-xs text-muted-foreground">
                  Add {formatInrFromPaise(freeShippingRemainingPaise)} more to
                  unlock free delivery.
                </p>
              )}
            </div>

            <Separator />

            <div className="flex items-center justify-between text-base font-semibold">
              <span>Estimated Total</span>
              <span className="tabular-nums">
                {formatInrFromPaise(grandTotalPaise)}
              </span>
            </div>

            <Alert>
              <Info className="size-4" />
              <AlertDescription className="text-xs">
                Final prices, stock availability, and coupons are verified
                atomically on the server at checkout.
              </AlertDescription>
            </Alert>
          </CardContent>
          <CardFooter>
            <Button className="w-full" size="lg" asChild>
              <Link href="/checkout">
                Proceed to Checkout
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
