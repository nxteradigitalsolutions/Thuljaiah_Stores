import { ProductCard } from '@/components/storefront/product-card';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { StoreProduct } from '@/data/storefront-catalog';
import { cn } from '@/lib/utils';

interface ProductGridProps {
  products: StoreProduct[];
  columns?: 3 | 4;
  className?: string;
}

export function ProductGrid({
  products,
  columns = 4,
  className,
}: ProductGridProps) {
  return (
    <div
      className={cn(
        'card-3d-scene grid grid-cols-2 items-stretch gap-3 sm:gap-5',
        columns === 4
          ? 'md:grid-cols-3 xl:grid-cols-4'
          : 'md:grid-cols-2 xl:grid-cols-3',
        className,
      )}
    >
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, idx) => (
        <Card key={idx} className="overflow-hidden rounded-xl">
          <Skeleton className="aspect-square w-full rounded-none" />
          <CardContent className="space-y-2 p-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-5 w-24 pt-1" />
          </CardContent>
          <CardFooter className="p-4 pt-0">
            <Skeleton className="h-10 w-full rounded-full" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
