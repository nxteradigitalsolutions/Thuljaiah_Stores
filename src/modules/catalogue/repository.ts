import type { SupabaseClient } from '@supabase/supabase-js';
import type { CategoryKey } from '@/data/storefront-catalog';
import type {
  AdminProductDetail,
  AdminProductImageDetail,
  AdminProductListItem,
  AdminVariantDetail,
  PaginatedResult,
  PublicCatalogQuery,
  PublicProductDTO,
} from '@/modules/catalogue/types';

interface JoinedProductRow {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  short_description: string | null;
  description: string | null;
  hsn_code: string | null;
  gst_rate_bps: number;
  is_featured: boolean;
  is_active: boolean;
  attributes: Record<string, string> | null;
  created_at: string;
  updated_at: string;
  category:
    | {
        id: string;
        name: string;
        slug: string;
        parent_id: string | null;
      }
    | {
        id: string;
        name: string;
        slug: string;
        parent_id: string | null;
      }[]
    | null;
  product_variants: Array<{
    id: string;
    sku: string;
    title: string;
    mrp_paise: number;
    price_paise: number;
    weight_grams: number | null;
    length_cm: number | null;
    width_cm: number | null;
    height_cm: number | null;
    barcode: string | null;
    is_default: boolean;
    is_active: boolean;
    sort_order: number;
    inventory:
      | {
          stock_qty: number;
          reserved_qty: number;
          available_qty: number;
          low_stock_threshold: number;
        }
      | Array<{
          stock_qty: number;
          reserved_qty: number;
          available_qty: number;
          low_stock_threshold: number;
        }>
      | null;
  }>;
  product_images: Array<{
    id: string;
    variant_id: string | null;
    storage_path: string;
    url: string;
    alt_text: string;
    sort_order: number;
    is_primary: boolean;
  }>;
}

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function toPublicProductDTO(
  row: JoinedProductRow,
  categoryMap: Map<string, { slug: string; name: string; parentId: string | null }>,
): PublicProductDTO {
  const cat = unwrapSingle(row.category);
  const parentCat =
    cat?.parent_id && categoryMap.has(cat.parent_id)
      ? categoryMap.get(cat.parent_id)!
      : null;

  const rootSlug = (parentCat?.slug ?? cat?.slug ?? 'puja-items') as CategoryKey;
  const rootName = parentCat?.name ?? cat?.name ?? 'Store';

  const activeVariants = (row.product_variants ?? [])
    .filter((v) => v.is_active)
    .sort((a, b) => a.sort_order - b.sort_order);

  const sortedImages = [...(row.product_images ?? [])].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order,
  );

  const attrEntries = Object.entries(row.attributes ?? {}).map(([label, value]) => ({
    label,
    value: String(value),
  }));

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: row.brand ?? 'Thuljaiah Stores',
    categorySlug: rootSlug,
    subcategorySlug: cat?.slug ?? rootSlug,
    categoryName: rootName,
    shortDescription: row.short_description ?? '',
    description: row.description ?? row.short_description ?? '',
    hsnCode: row.hsn_code ?? '',
    gstRateBps: row.gst_rate_bps,
    isFeatured: row.is_featured,
    createdAt: row.created_at,
    attributes: attrEntries,
    images: sortedImages.map((img) => ({
      id: img.id,
      url: img.url,
      alt: img.alt_text || row.name,
      isPrimary: img.is_primary,
    })),
    variants: activeVariants.map((v) => {
      const inv = unwrapSingle(v.inventory);
      return {
        id: v.id,
        sku: v.sku,
        title: v.title,
        mrpPaise: v.mrp_paise,
        pricePaise: v.price_paise,
        weightGrams: v.weight_grams ?? 0,
        availableQty: inv?.available_qty ?? 0,
        isDefault: v.is_default,
      };
    }),
  };
}

export async function fetchAllActiveProductsFromDb(
  supabase: SupabaseClient,
): Promise<PublicProductDTO[]> {
  const [{ data: categoriesData }, { data: productsData, error }] =
    await Promise.all([
      supabase
        .from('categories')
        .select('id, slug, name, parent_id')
        .eq('is_active', true),
      supabase
        .from('products')
        .select(
          `
          id, slug, name, brand, short_description, description,
          hsn_code, gst_rate_bps, is_featured, is_active, attributes,
          created_at, updated_at,
          category:categories!inner(id, name, slug, parent_id),
          product_variants!inner(
            id, sku, title, mrp_paise, price_paise, weight_grams,
            length_cm, width_cm, height_cm, barcode, is_default, is_active, sort_order,
            inventory(stock_qty, reserved_qty, available_qty, low_stock_threshold)
          ),
          product_images(id, variant_id, storage_path, url, alt_text, sort_order, is_primary)
        `,
        )
        .eq('is_active', true)
        .eq('product_variants.is_active', true),
    ]);

  if (error || !productsData) {
    throw new Error(error?.message ?? 'Failed to fetch active products');
  }

  const categoryMap = new Map<
    string,
    { slug: string; name: string; parentId: string | null }
  >();
  for (const cat of categoriesData ?? []) {
    categoryMap.set(cat.id, {
      slug: cat.slug,
      name: cat.name,
      parentId: cat.parent_id,
    });
  }

  return (productsData as unknown as JoinedProductRow[]).map((row) =>
    toPublicProductDTO(row, categoryMap),
  );
}

export async function fetchLiveInventoryMap(
  supabase: SupabaseClient,
  variantIds: string[],
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (variantIds.length === 0) return result;

  const { data, error } = await supabase
    .from('inventory')
    .select('variant_id, available_qty')
    .in('variant_id', variantIds);

  if (error || !data) {
    return result;
  }

  for (const row of data) {
    result.set(row.variant_id, row.available_qty);
  }
  return result;
}

export function filterAndPaginateProducts(
  products: PublicProductDTO[],
  query: PublicCatalogQuery,
): PaginatedResult<PublicProductDTO> {
  const q = query.q?.trim().toLowerCase() ?? '';
  const pageSize = query.pageSize ?? 12;
  const requestedPage = Math.max(1, query.page ?? 1);

  const filtered = products.filter((product) => {
    if (
      query.categorySlug &&
      product.categorySlug !== query.categorySlug &&
      product.subcategorySlug !== query.categorySlug
    ) {
      return false;
    }

    if (q) {
      const haystack = `${product.name} ${product.brand} ${product.shortDescription} ${product.categoryName} ${product.variants.map((v) => v.sku).join(' ')}`.toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }

    const defaultVariant =
      product.variants.find((v) => v.isDefault) ?? product.variants[0];
    if (!defaultVariant) return false;

    if (
      typeof query.minPricePaise === 'number' &&
      defaultVariant.pricePaise < query.minPricePaise
    ) {
      return false;
    }
    if (
      typeof query.maxPricePaise === 'number' &&
      defaultVariant.pricePaise > query.maxPricePaise
    ) {
      return false;
    }
    if (query.inStockOnly) {
      const hasStock = product.variants.some((v) => v.availableQty > 0);
      if (!hasStock) return false;
    }
    if (query.attribute) {
      const attrNeedle = query.attribute.trim().toLowerCase();
      const matchesAttr = product.attributes.some(
        (a) =>
          `${a.label}: ${a.value}`.toLowerCase() === attrNeedle ||
          a.value.toLowerCase().includes(attrNeedle) ||
          a.label.toLowerCase().includes(attrNeedle),
      );
      if (!matchesAttr) return false;
    }
    return true;
  });

  const sort = query.sort ?? 'featured';
  const sorted = [...filtered].sort((a, b) => {
    const varA = a.variants.find((v) => v.isDefault) ?? a.variants[0];
    const varB = b.variants.find((v) => v.isDefault) ?? b.variants[0];
    if (sort === 'price-asc') {
      return (varA?.pricePaise ?? 0) - (varB?.pricePaise ?? 0);
    }
    if (sort === 'price-desc') {
      return (varB?.pricePaise ?? 0) - (varA?.pricePaise ?? 0);
    }
    if (sort === 'name-asc') {
      return a.name.localeCompare(b.name);
    }
    if (sort === 'newest') {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;
    }
    if (a.isFeatured !== b.isFeatured) {
      return a.isFeatured ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  const totalCount = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(requestedPage, totalPages);
  const start = (currentPage - 1) * pageSize;

  return {
    items: sorted.slice(start, start + pageSize),
    totalCount,
    totalPages,
    currentPage,
    pageSize,
  };
}

export async function queryAdminProductsFromDb(
  supabase: SupabaseClient,
  params: { page: number; pageSize: number; q?: string; status?: 'all' | 'active' | 'inactive' },
): Promise<PaginatedResult<AdminProductListItem>> {
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = supabase
    .from('products')
    .select(
      `
      id, name, slug, brand, category_id, is_featured, is_active, gst_rate_bps, hsn_code, updated_at,
      category:categories(name),
      product_variants(price_paise, inventory(available_qty)),
      product_images(url, is_primary)
    `,
      { count: 'exact' },
    )
    .order('updated_at', { ascending: false })
    .range(from, to);

  if (params.q && params.q.trim().length > 0) {
    const clean = params.q.trim();
    query = query.or(`name.ilike.%${clean}%,slug.ilike.%${clean}%,brand.ilike.%${clean}%`);
  }

  if (params.status === 'active') {
    query = query.eq('is_active', true);
  } else if (params.status === 'inactive') {
    query = query.eq('is_active', false);
  }

  const { data, count, error } = await query;
  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to fetch admin products');
  }

  const items: AdminProductListItem[] = (data as unknown as JoinedProductRow[]).map((row) => {
    const cat = unwrapSingle(row.category);
    const prices = (row.product_variants ?? []).map((v) => v.price_paise);
    const totalAvailableQty = (row.product_variants ?? []).reduce((sum, v) => {
      const inv = unwrapSingle(v.inventory);
      return sum + (inv?.available_qty ?? 0);
    }, 0);
    const primaryImg =
      row.product_images?.find((i) => i.is_primary) ?? row.product_images?.[0];

    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      brand: row.brand,
      categoryId: (row as unknown as { category_id: string }).category_id,
      categoryName: cat?.name ?? 'Uncategorized',
      isFeatured: row.is_featured,
      isActive: row.is_active,
      gstRateBps: row.gst_rate_bps,
      hsnCode: row.hsn_code,
      variantCount: row.product_variants?.length ?? 0,
      minPricePaise: prices.length > 0 ? Math.min(...prices) : null,
      totalAvailableQty,
      primaryImageUrl: primaryImg?.url ?? null,
      updatedAt: row.updated_at,
    };
  });

  const totalCount = count ?? items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / params.pageSize));

  return {
    items,
    totalCount,
    totalPages,
    currentPage: params.page,
    pageSize: params.pageSize,
  };
}

export async function fetchAdminProductDetailFromDb(
  supabase: SupabaseClient,
  productId: string,
): Promise<AdminProductDetail | null> {
  const { data, error } = await supabase
    .from('products')
    .select(
      `
      id, category_id, name, slug, short_description, description,
      brand, hsn_code, gst_rate_bps, is_featured, is_active, attributes,
      product_variants(
        id, product_id, sku, title, mrp_paise, price_paise,
        weight_grams, length_cm, width_cm, height_cm, barcode,
        is_default, is_active, sort_order,
        inventory(stock_qty, reserved_qty, available_qty, low_stock_threshold)
      ),
      product_images(id, product_id, variant_id, storage_path, url, alt_text, sort_order, is_primary)
    `,
    )
    .eq('id', productId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const row = data as unknown as JoinedProductRow & { category_id: string };
  const variants: AdminVariantDetail[] = (row.product_variants ?? [])
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((v) => {
      const inv = unwrapSingle(v.inventory);
      return {
        id: v.id,
        productId: row.id,
        sku: v.sku,
        title: v.title,
        mrpPaise: v.mrp_paise,
        pricePaise: v.price_paise,
        weightGrams: v.weight_grams,
        lengthCm: v.length_cm,
        widthCm: v.width_cm,
        heightCm: v.height_cm,
        barcode: v.barcode,
        isDefault: v.is_default,
        isActive: v.is_active,
        sortOrder: v.sort_order,
        stockQty: inv?.stock_qty ?? 0,
        reservedQty: inv?.reserved_qty ?? 0,
        availableQty: inv?.available_qty ?? 0,
        lowStockThreshold: inv?.low_stock_threshold ?? 5,
      };
    });

  const images: AdminProductImageDetail[] = [...(row.product_images ?? [])]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
    .map((img) => ({
      id: img.id,
      productId: row.id,
      variantId: img.variant_id,
      storagePath: img.storage_path,
      url: img.url,
      altText: img.alt_text,
      sortOrder: img.sort_order,
      isPrimary: img.is_primary,
    }));

  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    slug: row.slug,
    shortDescription: row.short_description,
    description: row.description,
    brand: row.brand,
    hsnCode: row.hsn_code,
    gstRateBps: row.gst_rate_bps,
    isFeatured: row.is_featured,
    isActive: row.is_active,
    attributes: row.attributes ?? {},
    variants,
    images,
  };
}

export async function findVariantIdBySku(
  supabase: SupabaseClient,
  sku: string,
  excludeVariantId?: string,
): Promise<string | null> {
  let query = supabase
    .from('product_variants')
    .select('id')
    .eq('sku', sku);

  if (excludeVariantId) {
    query = query.neq('id', excludeVariantId);
  }

  const { data } = await query.maybeSingle();
  return data?.id ?? null;
}

export async function fetchProductSlugById(
  supabase: SupabaseClient,
  productId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from('products')
    .select('slug')
    .eq('id', productId)
    .maybeSingle();
  return data?.slug ?? null;
}
