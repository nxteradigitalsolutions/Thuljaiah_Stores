import type { ReactNode } from 'react';
import { StorefrontFooter } from '@/components/layout/storefront-footer';
import { StorefrontHeader } from '@/components/layout/storefront-header';
import { CartDrawer } from '@/components/storefront/cart-drawer';
import { CartProvider } from '@/components/storefront/cart-provider';
import { getCurrentCartSummary } from '@/modules/cart/service';

export default async function StorefrontLayout({
  children,
}: {
  children: ReactNode;
}) {
  const initialCart = await getCurrentCartSummary();

  return (
    <CartProvider initialCart={initialCart}>
      <div className="flex min-h-screen flex-col">
        <StorefrontHeader />
        <main className="flex-1">{children}</main>
        <StorefrontFooter />
      </div>
      <CartDrawer />
    </CartProvider>
  );
}
