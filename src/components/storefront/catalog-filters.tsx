'use client';

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Filter, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { STORE_CATEGORIES } from '@/data/storefront-catalog';
import type { CatalogSortOption } from '@/modules/catalogue/types';

export interface FilterCategoryOption {
  slug: string;
  name: string;
}

interface CatalogFilterSharedProps {
  categories?: FilterCategoryOption[];
  attributeOptions?: string[];
  lockedCategorySlug?: string;
  initialQuery?: string;
  initialCategory?: string;
  initialAttribute?: string;
  initialMaxPrice?: string;
  initialInStock?: boolean;
  initialSort?: CatalogSortOption;
  totalCount: number;
}

function useCatalogParamRouter() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function pushParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    next.delete('page');
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === '') {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function clearAll() {
    router.push(pathname);
  }

  return { pushParams, clearAll };
}

function FilterFields({
  categories = STORE_CATEGORIES.map((c) => ({ slug: c.slug, name: c.name })),
  attributeOptions = [],
  lockedCategorySlug,
  initialQuery = '',
  initialCategory = '',
  initialAttribute = '',
  initialMaxPrice = '',
  initialInStock = false,
  onAfterChange,
}: Omit<CatalogFilterSharedProps, 'totalCount' | 'initialSort'> & {
  onAfterChange?: () => void;
}) {
  const { pushParams, clearAll } = useCatalogParamRouter();
  const [searchValue, setSearchValue] = useState(initialQuery);

  const activeFilterCount =
    (initialQuery ? 1 : 0) +
    (!lockedCategorySlug && initialCategory ? 1 : 0) +
    (initialAttribute ? 1 : 0) +
    (initialMaxPrice ? 1 : 0) +
    (initialInStock ? 1 : 0);

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          pushParams({ q: searchValue.trim() || null });
          onAfterChange?.();
        }}
        className="space-y-2"
      >
        <Label htmlFor="catalog-search-input">Keyword Search</Label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Input
              id="catalog-search-input"
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Camphor, Dal, Churna..."
              className="pr-8"
            />
            {searchValue && (
              <button
                type="button"
                aria-label="Clear filter search"
                onClick={() => {
                  setSearchValue('');
                  if (initialQuery) {
                    pushParams({ q: null });
                    onAfterChange?.();
                  }
                }}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <Button type="submit" size="icon" aria-label="Apply search">
            <Search className="size-4" />
          </Button>
        </div>
      </form>

      {!lockedCategorySlug && (
        <div className="space-y-2">
          <Label htmlFor="filter-category">Department</Label>
          <Select
            value={initialCategory || 'all'}
            onValueChange={(value) => {
              pushParams({ category: value === 'all' ? null : value });
              onAfterChange?.();
            }}
          >
            <SelectTrigger id="filter-category" className="w-full">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Departments</SelectItem>
              {categories.map((category) => (
                <SelectItem key={category.slug} value={category.slug}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="filter-max-price">Price Ceiling</Label>
        <Select
          value={initialMaxPrice || 'any'}
          onValueChange={(value) => {
            pushParams({ maxPrice: value === 'any' ? null : value });
            onAfterChange?.();
          }}
        >
          <SelectTrigger id="filter-max-price" className="w-full">
            <SelectValue placeholder="Any Price" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="any">Any Price</SelectItem>
            <SelectItem value="15000">Under ₹150</SelectItem>
            <SelectItem value="25000">Under ₹250</SelectItem>
            <SelectItem value="50000">Under ₹500</SelectItem>
            <SelectItem value="100000">Under ₹1,000</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {attributeOptions.length > 0 && (
        <div className="space-y-2">
          <Label htmlFor="filter-attribute">Attribute / Material</Label>
          <Select
            value={initialAttribute || 'any'}
            onValueChange={(value) => {
              pushParams({ attr: value === 'any' ? null : value });
              onAfterChange?.();
            }}
          >
            <SelectTrigger id="filter-attribute" className="w-full">
              <SelectValue placeholder="Any Attribute" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">All Specifications</SelectItem>
              {attributeOptions.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="flex items-center gap-2.5 pt-1">
        <Checkbox
          id="filter-in-stock"
          checked={initialInStock}
          onCheckedChange={(checked) => {
            pushParams({ inStock: checked === true ? '1' : null });
            onAfterChange?.();
          }}
        />
        <Label htmlFor="filter-in-stock" className="cursor-pointer font-normal">
          In-stock items only
        </Label>
      </div>

      {activeFilterCount > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setSearchValue('');
            clearAll();
            onAfterChange?.();
          }}
          className="w-full justify-center text-muted-foreground"
        >
          <X className="size-4" />
          Clear all filters ({activeFilterCount})
        </Button>
      )}
    </div>
  );
}

export function CatalogFilters(
  props: Omit<CatalogFilterSharedProps, 'totalCount' | 'initialSort'>,
) {
  return (
    <aside
      aria-label="Desktop product filters"
      className="hidden rounded-xl border border-border/60 bg-card p-6 shadow-sm lg:block"
    >
      <h2 className="mb-4 font-serif text-xl font-bold text-foreground">
        Refine Results
      </h2>
      <FilterFields {...props} />
    </aside>
  );
}

export function CatalogToolbar(props: CatalogFilterSharedProps) {
  const { pushParams, clearAll } = useCatalogParamRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeFilterCount =
    (props.initialQuery ? 1 : 0) +
    (!props.lockedCategorySlug && props.initialCategory ? 1 : 0) +
    (props.initialAttribute ? 1 : 0) +
    (props.initialMaxPrice ? 1 : 0) +
    (props.initialInStock ? 1 : 0);

  return (
    <div className="mb-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="lg:hidden">
                <Filter className="size-4" />
                Filters
                {activeFilterCount > 0 && (
                  <span className="ml-1 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-full sm:max-w-xs">
              <SheetHeader>
                <SheetTitle className="font-serif">Filter Products</SheetTitle>
                <SheetDescription>
                  Refine Puja, Kirana, and Ayurvedic items.
                </SheetDescription>
              </SheetHeader>
              <div className="overflow-y-auto px-4 pb-6">
                <FilterFields
                  {...props}
                  onAfterChange={() => setMobileOpen(false)}
                />
              </div>
            </SheetContent>
          </Sheet>

          <p className="text-sm text-muted-foreground">
            Showing{' '}
            <span className="font-semibold text-foreground tabular-nums">
              {props.totalCount}
            </span>{' '}
            {props.totalCount === 1 ? 'product' : 'products'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Label
            htmlFor="catalog-sort"
            className="hidden text-xs text-muted-foreground sm:inline"
          >
            Sort by
          </Label>
          <Select
            value={props.initialSort ?? 'featured'}
            onValueChange={(value) => pushParams({ sort: value })}
          >
            <SelectTrigger id="catalog-sort" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="featured">Featured</SelectItem>
              <SelectItem value="newest">Newest Arrivals</SelectItem>
              <SelectItem value="price-asc">Price: Low to High</SelectItem>
              <SelectItem value="price-desc">Price: High to Low</SelectItem>
              <SelectItem value="name-asc">Name: A to Z</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Active:</span>
          {props.initialQuery && (
            <Badge variant="secondary" className="gap-1">
              Search: {props.initialQuery}
              <button
                type="button"
                onClick={() => pushParams({ q: null })}
                aria-label="Remove search filter"
              >
                <X className="size-3" />
              </button>
            </Badge>
          )}
          {!props.lockedCategorySlug && props.initialCategory && (
            <Badge variant="secondary" className="gap-1">
              Dept: {props.initialCategory}
              <button
                type="button"
                onClick={() => pushParams({ category: null })}
                aria-label="Remove category filter"
              >
                <X className="size-3" />
              </button>
            </Badge>
          )}
          {props.initialMaxPrice && (
            <Badge variant="secondary" className="gap-1">
              Under ₹{Math.round(Number(props.initialMaxPrice) / 100)}
              <button
                type="button"
                onClick={() => pushParams({ maxPrice: null })}
                aria-label="Remove price filter"
              >
                <X className="size-3" />
              </button>
            </Badge>
          )}
          {props.initialAttribute && (
            <Badge variant="secondary" className="gap-1">
              {props.initialAttribute}
              <button
                type="button"
                onClick={() => pushParams({ attr: null })}
                aria-label="Remove attribute filter"
              >
                <X className="size-3" />
              </button>
            </Badge>
          )}
          {props.initialInStock && (
            <Badge variant="secondary" className="gap-1">
              In stock only
              <button
                type="button"
                onClick={() => pushParams({ inStock: null })}
                aria-label="Remove in-stock filter"
              >
                <X className="size-3" />
              </button>
            </Badge>
          )}
          <button
            type="button"
            onClick={clearAll}
            className="font-medium text-primary hover:underline"
          >
            Reset all
          </button>
        </div>
      )}
    </div>
  );
}
