import type { StoreProduct } from '@/data/storefront-catalog';

export type CatalogSortOption =
  | 'featured'
  | 'price-asc'
  | 'price-desc'
  | 'name-asc'
  | 'newest';

export interface PublicCatalogQuery {
  q?: string;
  categorySlug?: string;
  attribute?: string;
  minPricePaise?: number;
  maxPricePaise?: number;
  inStockOnly?: boolean;
  sort?: CatalogSortOption;
  page?: number;
  pageSize?: number;
}

export interface SearchSuggestionItem {
  slug: string;
  name: string;
  categoryName: string;
  categorySlug: string;
  pricePaise: number;
  imageUrl: string;
}

export interface PaginatedResult<T> {
  items: T[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

export interface AdminProductListItem {
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  categoryId: string;
  categoryName: string;
  isFeatured: boolean;
  isActive: boolean;
  gstRateBps: number;
  hsnCode: string | null;
  variantCount: number;
  minPricePaise: number | null;
  totalAvailableQty: number;
  primaryImageUrl: string | null;
  updatedAt: string;
}

export interface AdminVariantDetail {
  id: string;
  productId: string;
  sku: string;
  title: string;
  mrpPaise: number;
  pricePaise: number;
  weightGrams: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  barcode: string | null;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
  stockQty: number;
  reservedQty: number;
  availableQty: number;
  lowStockThreshold: number;
}

export interface AdminProductImageDetail {
  id: string;
  productId: string;
  variantId: string | null;
  storagePath: string;
  url: string;
  altText: string;
  sortOrder: number;
  isPrimary: boolean;
}

export interface AdminProductDetail {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  description: string | null;
  brand: string | null;
  hsnCode: string | null;
  gstRateBps: number;
  isFeatured: boolean;
  isActive: boolean;
  attributes: Record<string, string>;
  variants: AdminVariantDetail[];
  images: AdminProductImageDetail[];
}

export type PublicProductDTO = StoreProduct;
