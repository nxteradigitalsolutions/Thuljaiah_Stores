import Link from 'next/link';
import { Clock, Mail, Phone, ShieldCheck, Store } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { STORE_CATEGORIES } from '@/data/storefront-catalog';
import { STORE_THEME } from '@/lib/theme';
import { toMailtoHref, toTelHref } from '@/lib/utils';

export function StorefrontFooter() {
  const copyrightYear = Math.max(2026, new Date().getFullYear());

  return (
    <footer className="mt-auto border-t border-border/60 bg-secondary">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link
              href="/"
              className="group inline-flex items-center gap-2.5"
            >
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs transition-transform group-hover:scale-105">
                <Store className="size-4" />
              </span>
              <span className="font-serif text-lg font-bold text-foreground">
                {STORE_THEME.brandName}
              </span>
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              {STORE_THEME.tagline}. Sourced, inspected, and packed directly from
              our single trusted Indian household store.
            </p>
            <div className="space-y-1.5 pt-1 text-xs text-muted-foreground">
              <p>
                <a
                  href={toMailtoHref(STORE_THEME.supportEmail)}
                  className="inline-flex items-center gap-2 transition-colors hover:text-primary hover:underline"
                >
                  <Mail className="size-3.5 shrink-0 text-primary" />
                  <span>{STORE_THEME.supportEmail}</span>
                </a>
              </p>
              {STORE_THEME.supportPhone && (
                <p>
                  <a
                    href={toTelHref(STORE_THEME.supportPhone)}
                    className="inline-flex items-center gap-2 tabular-nums transition-colors hover:text-primary hover:underline"
                  >
                    <Phone className="size-3.5 shrink-0 text-primary" />
                    <span>{STORE_THEME.supportPhone}</span>
                  </a>
                </p>
              )}
              <p className="flex items-center gap-2">
                <Clock className="size-3.5 shrink-0 text-primary" />
                <span>{STORE_THEME.supportHours}</span>
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Shop Categories
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/products" className="transition-colors hover:text-primary">
                  All Products
                </Link>
              </li>
              {STORE_CATEGORIES.map((category) => (
                <li key={category.id}>
                  <Link
                    href={`/categories/${category.slug}`}
                    className="transition-colors hover:text-primary"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Customer Care
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/cart" className="transition-colors hover:text-primary">
                  Shopping Cart
                </Link>
              </li>
              <li>
                <Link href="/checkout" className="transition-colors hover:text-primary">
                  Checkout
                </Link>
              </li>
              <li>
                <Link href="/scan-list" className="transition-colors hover:text-primary">
                  Scan / Upload List
                </Link>
              </li>
              <li>
                <Link href="/account/orders" className="transition-colors hover:text-primary">
                  Track Orders
                </Link>
              </li>
              <li>
                <Link href="/account" className="transition-colors hover:text-primary">
                  Saved Addresses
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Account &amp; Payments
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/login" className="transition-colors hover:text-primary">
                  Customer Sign In
                </Link>
              </li>
              <li>
                <Link href="/register" className="transition-colors hover:text-primary">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/admin" className="transition-colors hover:text-primary">
                  Store Admin
                </Link>
              </li>
            </ul>
            <p className="mt-4 flex items-center gap-1.5 text-xs font-medium text-primary">
              <ShieldCheck className="size-4 shrink-0" />
              <span>INR pricing inclusive of GST · Razorpay &amp; COD</span>
            </p>
          </div>
        </div>

        <Separator className="my-8 bg-border/50" />

        <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            Copyright © {copyrightYear} {STORE_THEME.brandName}. All rights
            reserved.
          </p>
          <p>{STORE_THEME.storeOrigin}</p>
        </div>
      </div>
    </footer>
  );
}
