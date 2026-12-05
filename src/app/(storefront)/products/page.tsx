import type { Metadata } from 'next';
import Link from 'next/link';
import { PackageSearch } from 'lucide-react';
import { Breadcrumbs } from '@/components/shared/breadcrumbs';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { PaginationControls } from '@/components/shared/pagination-controls';
import {
  CatalogFilters,
  CatalogToolbar,
} from '@/components/storefront/catalog-filters';
import { ProductGrid } from '@/components/storefront/product-grid';
import { Button } from '@/components/ui/button';
import {
  listAllActivePublicProducts,
  searchPublicProducts,
} from '@/modules/catalogue/service';
import type { CatalogSortOption } from '@/modules/catalogue/types';
import { listActiveCategoryTree } from '@/modules/categories/service';

export const metadata: Metadata = {
  title: 'All Products',
  description:
    'Browse Puja items, Kirana staples, and Ayurvedic wellness essentials at Thuljaiah Stores.',
};

interface ProductsPageProps {
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const params = await searchParams;
  const q = params.q?.trim() ?? '';
  const category = params.category ?? '';
  const attr = params.attr?.trim() ?? '';
  const maxPrice = params.maxPrice ? Number(params.maxPrice) : undefined;
  const inStockOnly = params.inStock === '1';
  const sort = (params.sort as CatalogSortOption | undefined) ?? 'featured';
  const page = params.page ? Number(params.page) : 1;

  const [result, categoryTree, allActive] = await Promise.all([
    searchPublicProducts({
      q,
      categorySlug: category || undefined,
      attribute: attr || undefined,
      maxPricePaise: Number.isFinite(maxPrice) ? maxPrice : undefined,
      inStockOnly,
      sort,
      page: Number.isFinite(page) ? page : 1,
      pageSize: 24,
    }),
    listActiveCategoryTree(),
    listAllActivePublicProducts(),
  ]);

  const filterCategories = categoryTree.map((c) => ({
    slug: c.slug,
    name: c.name,
  }));

  const attributeOptions = Array.from(
    new Set(
      allActive.flatMap((p) => p.attributes.map((a) => `${a.label}: ${a.value}`)),
    ),
  ).slice(0, 14);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[{ label: 'Home', href: '/' }, { label: 'Products' }]}
      />

      <PageHeader
        title={q ? `Search results for "${q}"` : 'Store Catalogue'}
        description="Authentic Puja samagri, unpolished Kirana staples, and classical Ayurvedic items."
        className="mb-8"
      />

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <CatalogFilters
            categories={filterCategories}
            attributeOptions={attributeOptions}
            initialQuery={q}
            initialCategory={category}
            initialAttribute={attr}
            initialMaxPrice={params.maxPrice ?? ''}
            initialInStock={inStockOnly}
          />
        </div>

        <div className="lg:col-span-9">
          <CatalogToolbar
            categories={filterCategories}
            attributeOptions={attributeOptions}
            initialQuery={q}
            initialCategory={category}
            initialAttribute={attr}
            initialMaxPrice={params.maxPrice ?? ''}
            initialInStock={inStockOnly}
            initialSort={sort}
            totalCount={result.totalCount}
          />

          {result.items.length === 0 ? (
            <EmptyState
              icon={<PackageSearch className="size-6" />}
              title="No matching products found"
              description="Try clearing your search query or adjusting the price, attribute, and stock filters."
              action={
                <Button asChild>
                  <Link href="/products">Reset Catalogue Filters</Link>
                </Button>
              }
            />
          ) : (
            <>
              <ProductGrid products={result.items} columns={3} />

              <PaginationControls
                basePath="/products"
                currentPage={result.currentPage}
                totalPages={result.totalPages}
                searchParams={params}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
