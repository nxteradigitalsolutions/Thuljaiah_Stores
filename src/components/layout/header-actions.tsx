'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, Mail, Menu, ShieldCheck, ShoppingBag, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useCart } from '@/components/storefront/cart-provider';
import { HeaderSearch } from '@/components/layout/header-search';
import { STORE_CATEGORIES } from '@/data/storefront-catalog';
import { STORE_THEME } from '@/lib/theme';
import { toMailtoHref } from '@/lib/utils';
import { signOutAction } from '@/modules/auth/actions';
import type { AuthenticatedUser } from '@/modules/auth/types';
import type { SearchSuggestionItem } from '@/modules/catalogue/types';

export function HeaderActions({
  authUser,
  suggestions = [],
}: {
  authUser: AuthenticatedUser | null;
  suggestions?: SearchSuggestionItem[];
}) {
  const pathname = usePathname();
  const { totalItems, openDrawer } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAccountActive = pathname.startsWith('/account');

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {authUser ? (
        <>
          {authUser.isAdmin && (
            <Button
              variant="ghost"
              size="sm"
              asChild
              className="hidden rounded-full px-3 text-muted-foreground hover:bg-indigo-tint hover:text-primary lg:inline-flex"
            >
              <Link href="/admin">
                <ShieldCheck className="size-4 text-primary" />
                <span>Admin</span>
              </Link>
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            asChild
            className={`hidden rounded-full px-3 sm:inline-flex ${
              isAccountActive
                ? 'bg-indigo-tint text-primary'
                : 'text-muted-foreground hover:bg-indigo-tint hover:text-primary'
            }`}
          >
            <Link href="/account">
              <User className="size-4" />
              <span>Account</span>
            </Link>
          </Button>
          <form action={signOutAction} className="hidden md:block">
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              className="rounded-full px-3 text-muted-foreground hover:bg-lotus-tint hover:text-lotus-coral"
            >
              <LogOut className="size-4" />
              <span>Sign out</span>
            </Button>
          </form>
        </>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          asChild
          className="hidden rounded-full px-3 text-muted-foreground hover:bg-indigo-tint hover:text-primary sm:inline-flex"
        >
          <Link href="/login">
            <User className="size-4" />
            <span>Sign in</span>
          </Link>
        </Button>
      )}

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={openDrawer}
        aria-label={`Open shopping cart with ${totalItems} items`}
        className="relative h-9 gap-2 rounded-full border-saffron-glow/55 bg-marigold-tint px-3.5 text-secondary-accent shadow-none transition-transform hover:-translate-y-0.5 hover:bg-saffron-glow/20 hover:text-secondary-accent"
      >
        <ShoppingBag className="size-4" />
        <span className="hidden font-semibold sm:inline">Cart</span>
        {totalItems > 0 && (
          <span
            key={totalItems}
            className="cart-pop inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-saffron-glow px-1.5 text-[11px] font-bold leading-none text-foreground tabular-nums"
          >
            {totalItems}
          </span>
        )}
      </Button>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Open mobile menu"
            className="md:hidden"
          >
            <Menu className="size-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-xs">
          <SheetHeader>
            <SheetTitle className="font-serif text-lg">
              {STORE_THEME.brandName}
            </SheetTitle>
            <SheetDescription>
              Puja, Kirana & Ayurvedic Essentials
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-6 px-4 pb-6">
            <HeaderSearch
              suggestions={suggestions}
              onSelect={() => setMobileOpen(false)}
            />

            <nav aria-label="Mobile categories" className="space-y-1">
              <p className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Shop Categories
              </p>
              <Link
                href="/products"
                onClick={() => setMobileOpen(false)}
                className="block rounded-md px-2 py-2 text-sm font-medium text-foreground hover:bg-secondary"
              >
                All Products
              </Link>
              {STORE_CATEGORIES.map((category) => (
                <Link
                  key={category.id}
                  href={`/categories/${category.slug}`}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-md px-2 py-2 text-sm font-medium text-foreground hover:bg-secondary"
                >
                  {category.name}
                </Link>
              ))}
              <Link
                href="/scan-list"
                onClick={() => setMobileOpen(false)}
                className="block rounded-md px-2 py-2 text-sm font-semibold text-secondary-accent hover:bg-marigold-tint"
              >
                Scan / Upload Shopping List
              </Link>
            </nav>

            <nav
              aria-label="Mobile account"
              className="space-y-1 border-t border-border pt-4"
            >
              <p className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Customer Account
              </p>
              <Link
                href="/cart"
                onClick={() => setMobileOpen(false)}
                className="block rounded-md px-2 py-2 text-sm text-foreground hover:bg-secondary"
              >
                Shopping Cart ({totalItems})
              </Link>
              {authUser ? (
                <>
                  <Link
                    href="/account"
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-md px-2 py-2 text-sm text-foreground hover:bg-secondary"
                  >
                    My Profile & Addresses
                  </Link>
                  <Link
                    href="/account/orders"
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-md px-2 py-2 text-sm text-foreground hover:bg-secondary"
                  >
                    Order History
                  </Link>
                  <Link
                    href="/account/lists"
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-md px-2 py-2 text-sm text-foreground hover:bg-secondary"
                  >
                    My Scanned Lists
                  </Link>
                  {authUser.isAdmin && (
                    <Link
                      href="/admin"
                      onClick={() => setMobileOpen(false)}
                      className="block rounded-md px-2 py-2 text-sm font-medium text-primary hover:bg-secondary"
                    >
                      Admin Console
                    </Link>
                  )}
                  <form
                    action={signOutAction}
                    onSubmit={() => setMobileOpen(false)}
                    className="pt-2"
                  >
                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      className="w-full justify-start"
                    >
                      <LogOut className="size-4" />
                      Sign out ({authUser.email})
                    </Button>
                  </form>
                </>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-md px-2 py-2 text-sm font-medium text-primary hover:bg-secondary"
                >
                  Sign in / Register
                </Link>
              )}
            </nav>

            <div className="border-t border-border pt-4">
              <a
                href={toMailtoHref(STORE_THEME.supportEmail)}
                className="flex items-center gap-2 rounded-md px-2 py-2 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-primary"
              >
                <Mail className="size-3.5 shrink-0 text-primary" />
                <span className="truncate">{STORE_THEME.supportEmail}</span>
              </a>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
