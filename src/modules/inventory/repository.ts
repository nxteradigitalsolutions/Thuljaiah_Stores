import type { SupabaseClient } from '@supabase/supabase-js';
import type { PaginatedResult } from '@/modules/catalogue/types';
import type {
  AdminInventoryRow,
  InventoryMovementRow,
} from '@/modules/inventory/types';

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export async function queryAdminInventoryFromDb(
  supabase: SupabaseClient,
  params: {
    page: number;
    pageSize: number;
    q?: string;
    lowStockOnly?: boolean;
  },
): Promise<PaginatedResult<AdminInventoryRow>> {
  const { data, error } = await supabase
    .from('inventory')
    .select(
      `
      id, variant_id, stock_qty, reserved_qty, available_qty, low_stock_threshold, updated_at,
      variant:product_variants!inner(
        id, product_id, sku, title, price_paise,
        product:products!inner(id, name, slug)
      )
    `,
    )
    .order('updated_at', { ascending: false });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to query inventory');
  }

  const mapped: AdminInventoryRow[] = data.map((row) => {
    const variant = unwrap(
      row.variant as unknown as {
        id: string;
        product_id: string;
        sku: string;
        title: string;
        price_paise: number;
        product: { id: string; name: string; slug: string } | { id: string; name: string; slug: string }[];
      },
    );
    const product = unwrap(variant?.product);
    return {
      inventoryId: row.id,
      variantId: row.variant_id,
      productId: product?.id ?? variant?.product_id ?? '',
      productName: product?.name ?? 'Product',
      productSlug: product?.slug ?? '',
      sku: variant?.sku ?? '',
      variantTitle: variant?.title ?? '',
      pricePaise: variant?.price_paise ?? 0,
      stockQty: row.stock_qty,
      reservedQty: row.reserved_qty,
      availableQty: row.available_qty,
      lowStockThreshold: row.low_stock_threshold,
      isLowStock: row.available_qty <= row.low_stock_threshold,
      updatedAt: row.updated_at,
    };
  });

  const q = params.q?.trim().toLowerCase() ?? '';
  const filtered = mapped.filter((item) => {
    if (params.lowStockOnly && !item.isLowStock) {
      return false;
    }
    if (q) {
      const hay = `${item.sku} ${item.productName} ${item.variantTitle}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / params.pageSize));
  const currentPage = Math.min(params.page, totalPages);
  const start = (currentPage - 1) * params.pageSize;

  return {
    items: filtered.slice(start, start + params.pageSize),
    totalCount,
    totalPages,
    currentPage,
    pageSize: params.pageSize,
  };
}

export async function queryInventoryMovementsFromDb(
  supabase: SupabaseClient,
  params: { page: number; pageSize: number; variantId?: string },
): Promise<PaginatedResult<InventoryMovementRow>> {
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = supabase
    .from('inventory_movements')
    .select(
      `
      id, variant_id, order_id, movement_type, qty_delta, stock_after,
      reserved_after, reason, created_by, created_at,
      variant:product_variants(sku, title, product:products(name))
    `,
      { count: 'exact' },
    )
    .order('created_at', { ascending: false })
    .range(from, to);

  if (params.variantId) {
    query = query.eq('variant_id', params.variantId);
  }

  const { data, count, error } = await query;
  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to fetch inventory movements');
  }

  const items: InventoryMovementRow[] = data.map((row) => {
    const variant = unwrap(
      row.variant as unknown as {
        sku: string;
        title: string;
        product: { name: string } | { name: string }[];
      },
    );
    const product = unwrap(variant?.product);

    return {
      id: row.id,
      variantId: row.variant_id,
      sku: variant?.sku ?? '',
      productName: product?.name ?? '',
      variantTitle: variant?.title ?? '',
      orderId: row.order_id,
      movementType: row.movement_type,
      qtyDelta: row.qty_delta,
      stockAfter: row.stock_after,
      reservedAfter: row.reserved_after,
      reason: row.reason,
      createdBy: row.created_by,
      createdAt: row.created_at,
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
