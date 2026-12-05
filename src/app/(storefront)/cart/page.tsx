import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/shared/breadcrumbs';
import { PageHeader } from '@/components/shared/page-header';
import { CartPageClient } from '@/components/storefront/cart-page-client';

export const metadata: Metadata = {
  title: 'Shopping Cart',
  description: 'Review your selected Puja, Kirana, and Ayurvedic items.',
};

export default function CartPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[{ label: 'Home', href: '/' }, { label: 'Shopping Cart' }]}
      />
      <PageHeader
        title="Shopping Cart"
        description="Review item quantities and shipping threshold before proceeding to checkout."
        className="mb-8"
      />
      <CartPageClient />
    </div>
  );
}
