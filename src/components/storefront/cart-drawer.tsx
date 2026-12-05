'use client';

import Link from 'next/link';
import { AlertCircle, ShoppingBag } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { CartItemRow } from '@/components/storefront/cart-item-row';
import { useCart } from '@/components/storefront/cart-provider';
import { formatInrFromPaise } from '@/lib/money';

export function CartDrawer() {
  const {
    cart,
    items,
    isDrawerOpen,
    isUpdating,
    cartError,
    closeDrawer,
    updateQuantity,
    removeItem,
    totalItems,
    subtotalPaise,
    freeShippingRemainingPaise,
  } = useCart();

  const threshold = Math.max(1, cart.freeShippingThresholdPaise || 49900);
  const freeProgressPct = Math.min(
    100,
    Math.round((subtotalPaise / threshold) * 100),
  );

  return (
    <Sheet open={isDrawerOpen} onOpenChange={(open) => !open && closeDrawer()}>
      <SheetContent className="flex w-full flex-col sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-serif text-xl">
            Shopping Cart ({totalItems})
          </SheetTitle>
          <SheetDescription>
            {freeShippingRemainingPaise === 0 && subtotalPaise > 0
              ? 'You unlocked free delivery on this order.'
              : subtotalPaise > 0
                ? `Add ${formatInrFromPaise(freeShippingRemainingPaise)} more for free delivery.`
                : 'Your cart is currently empty.'}
          </SheetDescription>
          {subtotalPaise > 0 && (
            <div className="pt-1.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${freeProgressPct}%` }}
                />
              </div>
            </div>
          )}
        </SheetHeader>

        <Separator />

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {cartError && (
            <Alert variant="destructive" className="mb-3">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">{cartError}</AlertDescription>
            </Alert>
          )}

          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                <ShoppingBag className="size-6" />
              </div>
              <p className="text-sm font-medium text-foreground">
                No items in your cart yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Explore Puja, Kirana, and Ayurvedic essentials.
              </p>
              <Button className="mt-5" onClick={closeDrawer} asChild>
                <Link href="/products">Browse Products</Link>
              </Button>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <CartItemRow
                  key={item.variantId}
                  item={item}
                  compact
                  disabled={isUpdating}
                  onUpdateQuantity={updateQuantity}
                  onRemove={removeItem}
                  onNavigate={closeDrawer}
                />
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <SheetFooter className="border-t border-border bg-card">
            <div className="w-full space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="text-base font-semibold text-foreground tabular-nums">
                  {formatInrFromPaise(subtotalPaise)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={closeDrawer} asChild>
                  <Link href="/cart">View Cart</Link>
                </Button>
                <Button onClick={closeDrawer} asChild>
                  <Link href="/checkout">Checkout</Link>
                </Button>
              </div>
            </div>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
