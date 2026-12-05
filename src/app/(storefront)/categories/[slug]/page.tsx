import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PackageSearch } from 'lucide-react';
import { Breadcrumbs } from '@/components/shared/breadcrumbs';
import { EmptyState } from '@/components/shared/empty-state';
import { PaginationControls } from '@/components/shared/pagination-controls';
import {
  CatalogFilters,
  CatalogToolbar,
} from '@/components/storefront/catalog-filters';
import { ProductGrid } from '@/components/storefront/product-grid';
import { Button } from '@/components/ui/button';
import { STORE_CATEGORIES } from '@/data/storefront-catalog';
import { STORE_THEME } from '@/lib/theme';
import { cn } from '@/lib/utils';
import {
  listAllActivePublicProducts,
  searchPublicProducts,
} from '@/modules/catalogue/service';
import type { CatalogSortOption } from '@/modules/catalogue/types';
import {
  getPublicCategoryBySlug,
  listActiveCategories,
} from '@/modules/categories/service';

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = await getPublicCategoryBySlug(slug);
  if (!category) {
    return { title: 'Category Not Found' };
  }
  return {
    title: category.name,
    description: category.description ?? undefined,
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  const { slug } = await params;
  const [allCategories, allActive] = await Promise.all([
    listActiveCategories(),
    listAllActivePublicProducts(),
  ]);
  const category = allCategories.find((c) => c.slug === slug);

  if (!category) {
    notFound();
  }

  const subcategories = allCategories.filter((c) => c.parentId === category.id);

  const query = await searchParams;
  const q = query.q?.trim() ?? '';
  const subcategory = query.subcategory ?? '';
  const attr = query.attr?.trim() ?? '';
  const maxPrice = query.maxPrice ? Number(query.maxPrice) : undefined;
  const inStockOnly = query.inStock === '1';
  const sort = (query.sort as CatalogSortOption | undefined) ?? 'featured';
  const page = query.page ? Number(query.page) : 1;

  const result = await searchPublicProducts({
    q,
    categorySlug: subcategory || category.slug,
    attribute: attr || undefined,
    maxPricePaise: Number.isFinite(maxPrice) ? maxPrice : undefined,
    inStockOnly,
    sort,
    page: Number.isFinite(page) ? page : 1,
    pageSize: 24,
  });

  const attributeOptions = Array.from(
    new Set(
      allActive
        .filter(
          (p) =>
            p.categorySlug === category.slug ||
            p.subcategorySlug === category.slug,
        )
        .flatMap((p) => p.attributes.map((a) => `${a.label}: ${a.value}`)),
    ),
  ).slice(0, 12);

  const knownCategory = STORE_CATEGORIES.find(
    (c) => c.slug === category.slug,
  );
  const accentKey = knownCategory?.accentKey ?? 'puja';
  const accent = STORE_THEME.categoryAccents[accentKey];
  const showcaseImageUrl =
    category.imageUrl ??
    knownCategory?.imageUrl ??
    '/images/categories/puja-items.svg';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="animate-enter mb-7">
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Products', href: '/products' },
            { label: category.name },
          ]}
        />

        <div
          className={cn(
            'flex flex-col justify-between gap-5 rounded-xl border bg-gradient-to-r p-6 shadow-sm md:flex-row md:items-center',
            accent.bannerGradientClass,
          )}
        >
          <div>
            <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              {category.name}
            </h1>
            {category.description && (
              <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
                {category.description}
              </p>
            )}

            {subcategories.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Link
                  href={`/categories/${category.slug}`}
                  className={cn(
                    'rounded-full px-4 py-1.5 text-xs font-semibold transition-colors',
                    !subcategory
                      ? cn(accent.solidBadgeClass, 'shadow-sm')
                      : 'border border-border bg-card text-foreground hover:border-primary',
                  )}
                >
                  All {category.name}
                </Link>
                {subcategories.map((sub) => (
                  <Link
                    key={sub.id}
                    href={`/categories/${category.slug}?subcategory=${sub.slug}`}
                    className={cn(
                      'rounded-full px-4 py-1.5 text-xs font-semibold transition-colors',
                      subcategory === sub.slug
                        ? cn(accent.solidBadgeClass, 'shadow-sm')
                        : 'border border-border bg-card text-foreground hover:border-primary',
                    )}
                  >
                    {sub.name}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div
            className={cn(
              'relative size-28 shrink-0 overflow-hidden rounded-xl border shadow-md',
              accent.borderClass,
              accent.tintBgClass,
            )}
          >
            <Image
              src={showcaseImageUrl}
              alt={`${category.name} showcase`}
              fill
              sizes="112px"
              unoptimized={showcaseImageUrl.startsWith('http')}
              className="object-cover"
            />
          </div>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <CatalogFilters
            lockedCategorySlug={category.slug}
            attributeOptions={attributeOptions}
            initialQuery={q}
            initialAttribute={attr}
            initialMaxPrice={query.maxPrice ?? ''}
            initialInStock={inStockOnly}
          />
        </div>

        <div className="lg:col-span-9">
          <CatalogToolbar
            lockedCategorySlug={category.slug}
            attributeOptions={attributeOptions}
            initialQuery={q}
            initialAttribute={attr}
            initialMaxPrice={query.maxPrice ?? ''}
            initialInStock={inStockOnly}
            initialSort={sort}
            totalCount={result.totalCount}
          />

          {result.items.length === 0 ? (
            <EmptyState
              icon={<PackageSearch className="size-6" />}
              title={`No items found in ${category.name}`}
              description="Adjust or clear your active filters to see all available products."
              action={
                <Button asChild>
                  <Link href={`/categories/${category.slug}`}>
                    View All {category.name}
                  </Link>
                </Button>
              }
            />
          ) : (
            <>
              <ProductGrid products={result.items} columns={3} />
              <PaginationControls
                basePath={`/categories/${category.slug}`}
                currentPage={result.currentPage}
                totalPages={result.totalPages}
                searchParams={query}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
