import type { Metadata } from 'next';
import Link from 'next/link';
import { Camera, CheckCircle2, ClipboardList, Truck } from 'lucide-react';
import { Breadcrumbs } from '@/components/shared/breadcrumbs';
import { ScanListClient } from '@/components/storefront/scan-list-client';
import {
  getCurrentAuthContext,
  getCustomerAccountData,
} from '@/modules/auth/service';
import type { CustomerAddress } from '@/modules/auth/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Scan or Upload Shopping List',
  description:
    'Snap a photo of your handwritten Kirana, Puja, or Ayurvedic shopping list and send it directly to Thuljaiah Stores for packing and doorstep delivery.',
};

const STEPS = [
  {
    title: '1. Snap or Upload List',
    text: 'Use your phone camera or upload a photo of your handwritten list.',
    icon: Camera,
  },
  {
    title: '2. Store Notes & Prices Items',
    text: 'Our team reads every line, checks stock, and prepares your itemized quote.',
    icon: ClipboardList,
  },
  {
    title: '3. Doorstep Delivery',
    text: 'Items are packed fresh and delivered with Cash on Delivery or UPI.',
    icon: Truck,
  },
];

export default async function ScanListPage() {
  const authUser = await getCurrentAuthContext();
  let defaultName = '';
  let defaultPhone = '';
  let defaultEmail = authUser?.email ?? '';
  let savedAddresses: CustomerAddress[] = [];

  if (authUser) {
    try {
      const accountData = await getCustomerAccountData();
      defaultName = accountData.profile?.fullName ?? '';
      defaultPhone = accountData.profile?.phone ?? '';
      defaultEmail = accountData.authUser.email;
      savedAddresses = accountData.addresses;
    } catch {
      // Fall back cleanly if profile row is unavailable.
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Scan / Upload List' },
        ]}
      />

      <div className="rounded-2xl border border-saffron-glow/40 bg-gradient-to-br from-marigold-tint via-card to-indigo-tint p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-saffron-glow/50 bg-card px-3 py-1 text-xs font-semibold text-secondary-accent">
              <CheckCircle2 className="size-3.5 text-primary" />
              Skip typing 25+ items manually
            </span>
            <h1 className="font-serif text-3xl font-bold text-foreground sm:text-4xl">
              Scan or Upload Your Shopping List
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              Have a handwritten monthly Kirana slip, festival Puja samagri list,
              or Ayurvedic list? Send a photo directly to Thuljaiah Stores — our
              team will note down every item and deliver them to your doorstep.
            </p>
          </div>
          {authUser && (
            <Link
              href="/account/lists"
              className="shrink-0 text-sm font-semibold text-primary hover:underline"
            >
              View My Submitted Lists →
            </Link>
          )}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="flex items-start gap-3 rounded-xl border border-border/50 bg-card/85 p-3.5"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-tint text-primary">
                  <Icon className="size-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-foreground">
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {step.text}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ScanListClient
        isAuthenticated={Boolean(authUser)}
        defaultName={defaultName}
        defaultPhone={defaultPhone}
        defaultEmail={defaultEmail}
        savedAddresses={savedAddresses}
      />
    </div>
  );
}
