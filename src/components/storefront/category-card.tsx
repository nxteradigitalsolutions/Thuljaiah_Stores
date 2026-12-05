import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { TiltCard } from '@/components/shared/tilt-card';
import { Card } from '@/components/ui/card';
import type { StoreCategory } from '@/data/storefront-catalog';
import { STORE_THEME } from '@/lib/theme';
import { cn } from '@/lib/utils';

export function CategoryCard({ category }: { category: StoreCategory }) {
  const accent = STORE_THEME.categoryAccents[category.accentKey];

  return (
    <Link href={`/categories/${category.slug}`} className="group block h-full">
      <TiltCard className="h-full rounded-xl">
        <Card
          className={cn(
            'flex h-full flex-col gap-0 overflow-hidden rounded-xl border bg-card py-0 shadow-md transition-shadow duration-300 group-hover:shadow-2xl',
            accent.borderClass,
          )}
        >
          <div
            className={cn(
              'relative aspect-[4/3] w-full overflow-hidden',
              accent.tintBgClass,
            )}
          >
            <Image
              src={category.imageUrl}
              alt={category.name}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <span
              className={cn(
                'absolute top-4 left-4 rounded-full px-3 py-1 text-[11px] font-semibold shadow-sm',
                accent.solidBadgeClass,
              )}
            >
              {category.shortLabel}
            </span>
          </div>
          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              <h3 className="font-serif text-2xl font-bold text-foreground">
                {category.name}
              </h3>
              <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                {category.description}
              </p>
            </div>
            <div
              className={cn(
                'mt-4 inline-flex items-center gap-1.5 text-sm font-semibold transition-transform group-hover:translate-x-1',
                accent.textAccentClass,
              )}
            >
              <span>Explore collection</span>
              <ArrowRight className="size-4" />
            </div>
          </div>
        </Card>
      </TiltCard>
    </Link>
  );
}
