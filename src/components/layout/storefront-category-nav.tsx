'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Camera } from 'lucide-react';
import { STORE_CATEGORIES } from '@/data/storefront-catalog';
import { STORE_THEME } from '@/lib/theme';
import { cn } from '@/lib/utils';

const HOVER_BY_ACCENT = {
  puja: 'hover:bg-puja-tint hover:text-puja-accent',
  kirana: 'hover:bg-kirana-tint hover:text-kirana-accent',
  ayurvedic: 'hover:bg-ayurveda-tint hover:text-ayurveda-accent',
} as const;

export function StorefrontCategoryNav() {
  const pathname = usePathname();
  const isAllActive = pathname === '/' || pathname === '/products';

  return (
    <nav
      aria-label="Category navigation"
      className="border-t border-border/45 bg-secondary/75"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-4 py-2 text-sm sm:px-6 lg:px-8">
        <Link
          href="/products"
          className={cn(
            'shrink-0 rounded-full px-4 py-1.5 font-semibold transition-colors',
            isAllActive
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-indigo-tint hover:text-primary',
          )}
        >
          All Products
        </Link>

        {STORE_CATEGORIES.map((category) => {
          const accent = STORE_THEME.categoryAccents[category.accentKey];
          const isActive = pathname === `/categories/${category.slug}`;

          return (
            <Link
              key={category.id}
              href={`/categories/${category.slug}`}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-1.5 font-semibold transition-colors',
                isActive
                  ? cn(accent.solidBadgeClass, 'shadow-sm')
                  : cn('text-muted-foreground', HOVER_BY_ACCENT[category.accentKey]),
              )}
            >
              <span
                className={cn(
                  'size-2 rounded-full',
                  isActive ? 'bg-white' : accent.dotClass,
                )}
                aria-hidden="true"
              />
              <span>{category.name}</span>
            </Link>
          );
        })}

        <Link
          href="/scan-list"
          className={cn(
            'ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-1.5 font-semibold transition-colors',
            pathname === '/scan-list'
              ? 'border-saffron-glow bg-saffron-glow text-foreground shadow-sm'
              : 'border-saffron-glow/55 bg-marigold-tint text-secondary-accent hover:bg-saffron-glow/25',
          )}
        >
          <Camera className="size-3.5" />
          <span>Scan List</span>
        </Link>
      </div>
    </nav>
  );
}
