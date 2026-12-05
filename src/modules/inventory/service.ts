import type { SupabaseClient } from '@supabase/supabase-js';
import { CACHE_TAGS, revalidateCatalogTags } from '@/lib/cache';
import { ConflictError, ValidationError } from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/modules/auth/service';
import type { PaginatedResult } from '@/modules/catalogue/types';
import {
  queryAdminInventoryFromDb,
  queryInventoryMovementsFromDb,
} from '@/modules/inventory/repository';
import {
  adjustInventorySchema,
  updateLowStockThresholdSchema,
} from '@/modules/inventory/schema';
import type {
  AdminInventoryRow,
  InventoryMovementRow,
} from '@/modules/inventory/types';

export async function listAdminInventory(
  params: { page?: number; pageSize?: number; q?: string; lowStockOnly?: boolean },
  client?: SupabaseClient,
): Promise<PaginatedResult<AdminInventoryRow>> {
  const supabase = client ?? (await createClient());
  await requireAdmin(supabase);

  return queryAdminInventoryFromDb(supabase, {
    page: Math.max(1, params.page ?? 1),
    pageSize: Math.min(50, Math.max(1, params.pageSize ?? 20)),
    q: params.q,
    lowStockOnly: Boolean(params.lowStockOnly),
  });
}

export async function listInventoryMovements(
  params: { page?: number; pageSize?: number; variantId?: string },
  client?: SupabaseClient,
): Promise<PaginatedResult<InventoryMovementRow>> {
  const supabase = client ?? (await createClient());
  await requireAdmin(supabase);

  return queryInventoryMovementsFromDb(supabase, {
    page: Math.max(1, params.page ?? 1),
    pageSize: Math.min(50, Math.max(1, params.pageSize ?? 25)),
    variantId: params.variantId,
  });
}

export async function adjustInventoryStock(
  rawInput: unknown,
  client?: SupabaseClient,
): Promise<{
  variantId: string;
  stockQty: number;
  reservedQty: number;
  availableQty: number;
}> {
  const supabase = client ?? (await createClient());
  await requireAdmin(supabase);

  const parsed = adjustInventorySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid stock adjustment payload.',
    );
  }

  const { data, error } = await supabase.rpc('adjust_inventory', {
    p_variant_id: parsed.data.variantId,
    p_qty_delta: parsed.data.qtyDelta,
    p_movement_type: parsed.data.movementType,
    p_reason: parsed.data.reason,
  });

  if (error || !data) {
    const msg = error?.message ?? 'Failed to adjust inventory.';
    if (msg.includes('CONFLICT:')) {
      throw new ConflictError(msg.replace('CONFLICT:', '').trim());
    }
    throw new ValidationError(msg);
  }

  revalidateCatalogTags(
    [CACHE_TAGS.products],
    ['/products', '/admin/inventory', '/admin/products'],
  );

  const result = data as {
    variant_id: string;
    stock_qty: number;
    reserved_qty: number;
    available_qty: number;
  };

  return {
    variantId: result.variant_id,
    stockQty: result.stock_qty,
    reservedQty: result.reserved_qty,
    availableQty: result.available_qty,
  };
}

export async function updateLowStockThreshold(
  rawInput: unknown,
  client?: SupabaseClient,
): Promise<void> {
  const supabase = client ?? (await createClient());
  const adminUser = await requireAdmin(supabase);

  const parsed = updateLowStockThresholdSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid low-stock threshold.',
    );
  }

  const { error } = await supabase
    .from('inventory')
    .update({ low_stock_threshold: parsed.data.lowStockThreshold })
    .eq('variant_id', parsed.data.variantId);

  if (error) {
    throw new ValidationError(error.message);
  }

  let auditClient = supabase;
  try {
    auditClient = createAdminClient();
  } catch {
    // Fallback for mocked test environments without service-role env vars
  }

  await auditClient.from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: 'inventory.threshold_update',
    entity_type: 'inventory',
    entity_id: parsed.data.variantId,
    new_values: { low_stock_threshold: parsed.data.lowStockThreshold },
  });

  revalidateCatalogTags([], ['/admin/inventory']);
}
