'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Boxes,
  ClipboardList,
  ExternalLink,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  TicketPercent,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { STORE_THEME } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { signOutAction } from '@/modules/auth/actions';

const adminNavItems = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag, exact: false },
  { href: '/admin/list-orders', label: 'List Orders', icon: ClipboardList, exact: false },
  { href: '/admin/products', label: 'Products', icon: Package, exact: false },
  {
    href: '/admin/categories',
    label: 'Categories',
    icon: FolderTree,
    exact: false,
  },
  { href: '/admin/inventory', label: 'Inventory', icon: Boxes, exact: false },
  { href: '/admin/customers', label: 'Customers', icon: Users, exact: false },
  {
    href: '/admin/coupons',
    label: 'Coupons',
    icon: TicketPercent,
    exact: false,
  },
  { href: '/admin/reports', label: 'Reports', icon: BarChart3, exact: false },
  { href: '/admin/settings', label: 'Settings', icon: Settings, exact: false },
];

function AdminNavList({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex flex-col gap-1 p-3" aria-label="Admin">
      {adminNavItems.map((item) => {
        const Icon = item.icon;
        const isActive = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'inline-flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition-colors',
              isActive
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-indigo-tint hover:text-primary',
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function AdminFooterActions({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="mt-auto space-y-2 border-t border-border/50 p-4">
      <Link
        href="/"
        onClick={onNavigate}
        className="flex items-center justify-between rounded-lg border border-border px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-marigold-tint/40 lg:hidden"
      >
        <span>View Storefront</span>
        <ExternalLink className="size-3.5 text-muted-foreground" />
      </Link>
      <form action={signOutAction}>
        <Button
          type="submit"
          variant="outline"
          size="sm"
          className="w-full justify-start rounded-lg border-border text-muted-foreground hover:bg-lotus-tint hover:text-lotus-coral"
        >
          <LogOut className="size-4" />
          Sign out
        </Button>
      </form>
    </div>
  );
}

export function AdminSidebar({ adminEmail }: { adminEmail?: string }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      {/* Mobile / Tablet Sticky Admin Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Open admin navigation"
              >
                <Menu className="size-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-72 flex-col p-0">
              <SheetHeader className="border-b border-border px-4 py-3.5 text-left">
                <SheetTitle className="flex items-center gap-2 font-serif text-base">
                  <ShieldCheck className="size-4 text-primary" />
                  {STORE_THEME.brandName}
                </SheetTitle>
                <SheetDescription className="truncate text-xs">
                  {adminEmail ?? 'Admin Console'}
                </SheetDescription>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto">
                <AdminNavList
                  pathname={pathname}
                  onNavigate={() => setMobileOpen(false)}
                />
              </div>
              <AdminFooterActions onNavigate={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>

          <Link
            href="/admin"
            className="truncate font-serif text-base font-semibold text-foreground"
          >
            {STORE_THEME.brandName} Admin
          </Link>
        </div>

        <Button variant="ghost" size="xs" asChild>
          <Link href="/">Storefront</Link>
        </Button>
      </header>

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:min-h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-card">
        <Link
          href="/admin"
          className="group flex h-16 items-center gap-2.5 border-b border-border px-5 transition-colors hover:bg-secondary/40"
        >
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground transition-transform group-hover:scale-105">
            <ShieldCheck className="size-4" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="font-serif text-sm font-semibold text-foreground">
              {STORE_THEME.brandName}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {adminEmail ?? 'Admin Console'}
            </p>
          </div>
        </Link>

        <div className="flex-1 overflow-y-auto">
          <AdminNavList pathname={pathname} />
        </div>

        <AdminFooterActions />
      </aside>
    </>
  );
}
