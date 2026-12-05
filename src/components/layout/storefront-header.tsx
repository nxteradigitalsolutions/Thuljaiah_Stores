import Link from 'next/link';
import { Store } from 'lucide-react';
import { HeaderActions } from '@/components/layout/header-actions';
import { HeaderSearch } from '@/components/layout/header-search';
import { StorefrontCategoryNav } from '@/components/layout/storefront-category-nav';
import { STORE_THEME } from '@/lib/theme';
import { getCurrentAuthContext } from '@/modules/auth/service';
import { listSearchSuggestionItems } from '@/modules/catalogue/service';

export async function StorefrontHeader() {
  const [authUser, suggestions] = await Promise.all([
    getCurrentAuthContext(),
    listSearchSuggestionItems(),
  ]);

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-card shadow-xs">
      {/* Announcement Bar */}
      <div className="bg-primary px-4 py-2 text-center text-xs font-semibold tracking-wide text-primary-foreground">
        Free delivery above ₹499 · Authentic Puja, Kirana &amp; Ayurvedic Essentials · Razorpay UPI &amp; COD
      </div>

      {/* Main Header Row */}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:gap-6 lg:px-8">
        <Link href="/" className="group flex shrink-0 items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm transition-transform group-hover:scale-105">
            <Store className="size-5" />
          </span>
          <div className="leading-tight">
            <span className="block font-serif text-lg font-bold tracking-tight text-foreground sm:text-xl">
              {STORE_THEME.brandName}
            </span>
            <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-primary sm:block">
              Puja · Kirana · Ayurveda
            </span>
          </div>
        </Link>

        <HeaderSearch
          className="hidden max-w-xl flex-1 md:block"
          suggestions={suggestions}
        />

        <HeaderActions authUser={authUser} suggestions={suggestions} />
      </div>

      {/* Dedicated Mobile Search Row */}
      <div className="border-t border-border/50 px-4 py-2 md:hidden">
        <HeaderSearch suggestions={suggestions} />
      </div>

      {/* Category Sub-Navigation */}
      <StorefrontCategoryNav />
    </header>
  );
}
