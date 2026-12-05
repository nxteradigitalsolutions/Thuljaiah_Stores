import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/shared/breadcrumbs';
import { PageHeader } from '@/components/shared/page-header';
import { CheckoutClient } from '@/components/storefront/checkout-client';
import { requireAuthPage } from '@/modules/auth/guards';
import { getCheckoutPreview } from '@/modules/checkout/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'Confirm your delivery address and payment method.',
};

export default async function CheckoutPage() {
  await requireAuthPage('/checkout');
  const preview = await getCheckoutPreview();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Cart', href: '/cart' },
          { label: 'Checkout' },
        ]}
      />
      <PageHeader
        title="Checkout"
        description="Review your delivery address, select Razorpay or COD, and confirm your order."
        className="mb-8"
      />
      <CheckoutClient preview={preview} />
    </div>
  );
}
