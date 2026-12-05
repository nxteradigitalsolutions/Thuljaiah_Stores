import Image from 'next/image';
import Link from 'next/link';
import { TiltCard } from '@/components/shared/tilt-card';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { PriceDisplay } from '@/components/shared/price-display';
import { QuickAddButton } from '@/components/storefront/quick-add-button';
import {
  getDefaultVariant,
  getPrimaryImage,
  type CategoryKey,
  type StoreProduct,
} from '@/data/storefront-catalog';
import { STORE_THEME } from '@/lib/theme';
import { cn } from '@/lib/utils';

const ACCENT_KEY_BY_SLUG: Record<
  CategoryKey,
  keyof typeof STORE_THEME.categoryAccents
> = {
  'puja-items': 'puja',
  'kirana-items': 'kirana',
  'ayurvedic-general-items': 'ayurvedic',
};

export function ProductCard({ product }: { product: StoreProduct }) {
  const defaultVariant = getDefaultVariant(product);
  const primaryImage = getPrimaryImage(product);
  const accentKey = ACCENT_KEY_BY_SLUG[product.categorySlug] ?? 'puja';
  const accent = STORE_THEME.categoryAccents[accentKey];

  const discountPercent =
    defaultVariant.mrpPaise > defaultVariant.pricePaise
      ? Math.round(
          ((defaultVariant.mrpPaise - defaultVariant.pricePaise) /
            defaultVariant.mrpPaise) *
            100,
        )
      : 0;
  const isOutOfStock = defaultVariant.availableQty <= 0;
  const isLowStock =
    defaultVariant.availableQty > 0 && defaultVariant.availableQty <= 5;

  return (
    <TiltCard className="h-full rounded-xl">
      <Card className="group flex h-full flex-col justify-between gap-0 overflow-hidden rounded-xl border border-border/60 bg-card p-3 shadow-sm transition-shadow duration-300 hover:border-primary/40 hover:shadow-2xl sm:p-4">
        <div>
          <Link
            href={`/products/${product.slug}`}
            className={cn(
              'relative mb-3 block aspect-square w-full overflow-hidden rounded-lg',
              accent.tintBgClass,
            )}
          >
            <Image
              src={primaryImage.url}
              alt={primaryImage.alt || product.name}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              unoptimized={primaryImage.url.startsWith('http')}
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
            {discountPercent > 0 && (
              <span className="shimmer-badge absolute top-2.5 left-2.5 rounded-full bg-secondary-container px-2.5 py-1 text-[11px] font-bold text-[#311200] shadow-xs">
                {discountPercent}% OFF
              </span>
            )}
            {isOutOfStock ? (
              <Badge
                variant="secondary"
                className="absolute right-2.5 bottom-2.5 rounded-full border border-destructive/25 bg-lotus-tint text-[11px] font-semibold text-destructive shadow-xs"
              >
                Out of stock
              </Badge>
            ) : isLowStock ? (
              <Badge
                variant="secondary"
                className="absolute right-2.5 bottom-2.5 rounded-full border-0 bg-warning-container text-[11px] font-semibold text-on-warning-container shadow-xs"
              >
                Only {defaultVariant.availableQty} left
              </Badge>
            ) : null}
          </Link>

          <CardContent className="flex flex-col gap-1.5 px-0 py-0">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span
                className={cn(
                  'truncate rounded-full px-2.5 py-0.5 font-semibold',
                  accent.badgeClass,
                )}
              >
                {product.categoryName}
              </span>
              <span className="shrink-0 font-semibold text-muted-foreground">
                {defaultVariant.title}
              </span>
            </div>

            <Link
              href={`/products/${product.slug}`}
              className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-foreground transition-colors hover:text-primary sm:text-base"
            >
              {product.name}
            </Link>

            <p className="hidden line-clamp-2 text-xs text-muted-foreground sm:block">
              {product.shortDescription}
            </p>
          </CardContent>
        </div>

        <div className="mt-3 border-t border-border/45 pt-3">
          <div className="mb-3">
            <PriceDisplay
              pricePaise={defaultVariant.pricePaise}
              mrpPaise={defaultVariant.mrpPaise}
            />
          </div>

          <CardFooter className="p-0">
            <QuickAddButton
              productId={product.id}
              productSlug={product.slug}
              productName={product.name}
              variantId={defaultVariant.id}
              variantTitle={defaultVariant.title}
              sku={defaultVariant.sku}
              imageUrl={primaryImage.url}
              unitPricePaise={defaultVariant.pricePaise}
              unitMrpPaise={defaultVariant.mrpPaise}
              availableQty={defaultVariant.availableQty}
            />
          </CardFooter>
        </div>
      </Card>
    </TiltCard>
  );
}
