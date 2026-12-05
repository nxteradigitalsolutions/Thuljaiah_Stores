'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Camera, PackageCheck, User } from 'lucide-react';
import { cn } from '@/lib/utils';

const accountLinks = [
  { href: '/account', label: 'Profile & Addresses', icon: User },
  { href: '/account/orders', label: 'Order History', icon: PackageCheck },
  { href: '/account/lists', label: 'Scanned Lists', icon: Camera },
];

export function AccountNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Customer account sections"
      className="flex gap-2.5 overflow-x-auto pb-1 lg:flex-col"
    >
      {accountLinks.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === '/account'
            ? pathname === '/account'
            : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'inline-flex shrink-0 items-center gap-3 rounded-lg border px-4 py-3 text-sm font-semibold transition-colors',
              isActive
                ? 'border-primary/30 bg-indigo-tint text-primary shadow-xs'
                : 'border-border/60 bg-card text-muted-foreground hover:bg-marigold-tint/40 hover:text-secondary-accent',
            )}
          >
            <Icon className="size-4" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
