import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { extensionFromMime, optimizeUploadedImage } from '@/lib/image-optimizer';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin, requireAuth } from '@/modules/auth/service';
import {
  MAX_IMAGE_BYTES,
  normalizeImageMimeType,
  ALLOWED_IMAGE_MIME_TYPES,
} from '@/modules/catalogue/schema';
import {
  adminUpdateListRequestSchema,
  createListRequestMetaSchema,
} from '@/modules/list-orders/schema';
import type {
  CatalogPickerVariant,
  ListDeliveryAddress,
  ListPaymentMethod,
  ListRequestDetail,
  ListRequestItemRecord,
  ListRequestStatus,
  ListRequestSummary,
} from '@/modules/list-orders/types';

export const SHOPPING_LISTS_BUCKET = 'shopping-lists';

function isListTableMissingError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    Boolean(err.message?.includes('list_requests'))
  );
}

function generateListRequestNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = randomUUID().slice(0, 4).toUpperCase();
  return `TS-LIST-${y}${m}${d}-${rand}`;
}

function parseDeliveryAddress(raw: unknown): ListDeliveryAddress {
  const obj = (raw ?? {}) as Record<string, unknown>;
  return {
    recipientName: String(obj.recipientName ?? 'Customer'),
    phone: String(obj.phone ?? ''),
    line1: String(obj.line1 ?? ''),
    line2: obj.line2 ? String(obj.line2) : null,
    city: String(obj.city ?? ''),
    state: String(obj.state ?? ''),
    postalCode: String(obj.postalCode ?? ''),
  };
}

async function signStorageImagePath(
  adminClient: SupabaseClient,
  storagePath: string | null,
): Promise<string | null> {
  if (!storagePath) return null;
  const { data, error } = await adminClient.storage
    .from(SHOPPING_LISTS_BUCKET)
    .createSignedUrl(storagePath, 3600);
  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}

function mapListRequestRow(
  row: Record<string, unknown>,
  itemCount: number,
  imageSignedUrl: string | null,
): ListRequestSummary {
  return {
    id: String(row.id),
    requestNumber: String(row.request_number),
    userId: row.user_id ? String(row.user_id) : null,
    customerName: String(row.customer_name),
    customerPhone: String(row.customer_phone),
    customerEmail: row.customer_email ? String(row.customer_email) : null,
    deliveryAddress: parseDeliveryAddress(row.delivery_address),
    customerNotes: row.customer_notes ? String(row.customer_notes) : null,
    imageStoragePath: row.image_storage_path
      ? String(row.image_storage_path)
      : null,
    imageSignedUrl,
    status: String(row.status ?? 'submitted') as ListRequestStatus,
    adminNotes: row.admin_notes ? String(row.admin_notes) : null,
    quotedTotalPaise: Number(row.quoted_total_paise ?? 0),
    paymentMethod: String(row.payment_method ?? 'cod') as ListPaymentMethod,
    itemCount,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapListRequestItemRow(row: Record<string, unknown>): ListRequestItemRecord {
  return {
    id: String(row.id),
    listRequestId: String(row.list_request_id),
    variantId: row.variant_id ? String(row.variant_id) : null,
    itemName: String(row.item_name),
    quantityText: String(row.quantity_text ?? '1'),
    unitPricePaise: Number(row.unit_price_paise ?? 0),
    lineTotalPaise: Number(row.line_total_paise ?? 0),
    isAvailable: Boolean(row.is_available ?? true),
    sortOrder: Number(row.sort_order ?? 0),
  };
}

export async function createShoppingListRequest(params: {
  userId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  customerNotes?: string;
  paymentMethod?: string;
  image?: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    fileBytes: Uint8Array;
  } | null;
}): Promise<{ id: string; requestNumber: string; status: ListRequestStatus }> {
  const parsed = createListRequestMetaSchema.safeParse({
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    customerEmail: params.customerEmail ?? '',
    line1: params.line1,
    line2: params.line2 ?? '',
    city: params.city,
    state: params.state,
    postalCode: params.postalCode,
    customerNotes: params.customerNotes ?? '',
    paymentMethod: params.paymentMethod ?? 'cod',
    hasImage: Boolean(params.image),
  });

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid shopping list submission.',
    );
  }

  let validatedImage:
    | { normalizedMime: string; fileBytes: Uint8Array }
    | null = null;

  if (params.image) {
    const normalizedMime = normalizeImageMimeType(
      params.image.mimeType,
      params.image.fileName,
    );
    if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalizedMime)) {
      throw new ValidationError(
        'Only JPEG, PNG, and WebP photos are supported.',
      );
    }
    if (params.image.sizeBytes <= 0 || params.image.sizeBytes > MAX_IMAGE_BYTES) {
      throw new ValidationError(
        'List photo must be non-empty and under 5 MB.',
      );
    }
    validatedImage = { normalizedMime, fileBytes: params.image.fileBytes };
  }

  const adminClient = createAdminClient();
  const requestNumber = generateListRequestNumber();
  let uploadedPath: string | null = null;

  if (validatedImage) {
    const optimized = await optimizeUploadedImage(
      validatedImage.fileBytes,
      validatedImage.normalizedMime,
      { maxDimension: 1600, jpegQuality: 85 },
    );
    const ext = extensionFromMime(optimized.mimeType);
    uploadedPath = `requests/${requestNumber.toLowerCase()}-${randomUUID()}.${ext}`;

    const { error: bucketErr } = await adminClient.storage
      .from(SHOPPING_LISTS_BUCKET)
      .upload(uploadedPath, optimized.bytes, {
        contentType: optimized.mimeType,
        upsert: false,
      });

    if (bucketErr) {
      throw new ValidationError(`Could not upload list photo: ${bucketErr.message}`);
    }
  }

  const deliveryAddress: ListDeliveryAddress = {
    recipientName: parsed.data.customerName,
    phone: parsed.data.customerPhone,
    line1: parsed.data.line1,
    line2: parsed.data.line2 || null,
    city: parsed.data.city,
    state: parsed.data.state,
    postalCode: parsed.data.postalCode,
  };

  const { data: inserted, error: insertError } = await adminClient
    .from('list_requests')
    .insert({
      request_number: requestNumber,
      user_id: params.userId,
      customer_name: parsed.data.customerName,
      customer_phone: parsed.data.customerPhone,
      customer_email: parsed.data.customerEmail || null,
      delivery_address: deliveryAddress,
      customer_notes: parsed.data.customerNotes || null,
      image_storage_path: uploadedPath,
      status: 'submitted',
      payment_method: parsed.data.paymentMethod,
    })
    .select('id, request_number, status')
    .single();

  if (insertError || !inserted) {
    if (uploadedPath) {
      await adminClient.storage.from(SHOPPING_LISTS_BUCKET).remove([uploadedPath]);
    }
    if (isListTableMissingError(insertError)) {
      throw new ValidationError(
        'Shopping list database tables are not initialized yet. Please run migration 20261205000001_shopping_list_requests.sql in Supabase SQL Editor.',
      );
    }
    throw new ValidationError(
      insertError?.message ?? 'Failed to save your shopping list.',
    );
  }

  revalidatePath('/admin/list-orders');
  if (params.userId) {
    revalidatePath('/account/lists');
  }

  return {
    id: String(inserted.id),
    requestNumber: String(inserted.request_number),
    status: String(inserted.status) as ListRequestStatus,
  };
}

export async function listCustomerListRequests(): Promise<{
  schemaReady: boolean;
  requests: ListRequestDetail[];
}> {
  const supabase = await createClient();
  const authUser = await requireAuth(supabase);
  const adminClient = createAdminClient();

  const { data: rows, error } = await adminClient
    .from('list_requests')
    .select('*')
    .eq('user_id', authUser.id)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    if (isListTableMissingError(error)) {
      return { schemaReady: false, requests: [] };
    }
    throw new Error(error.message);
  }

  const listIds = (rows ?? []).map((r) => String(r.id));
  const { data: itemRows } = listIds.length
    ? await adminClient
        .from('list_request_items')
        .select('*')
        .in('list_request_id', listIds)
        .order('sort_order', { ascending: true })
    : { data: [] };

  const itemsByListId = new Map<string, ListRequestItemRecord[]>();
  for (const row of itemRows ?? []) {
    const mapped = mapListRequestItemRow(row as Record<string, unknown>);
    const group = itemsByListId.get(mapped.listRequestId) ?? [];
    group.push(mapped);
    itemsByListId.set(mapped.listRequestId, group);
  }

  const requests = await Promise.all(
    (rows ?? []).map(async (row) => {
      const rec = row as Record<string, unknown>;
      const items = itemsByListId.get(String(rec.id)) ?? [];
      const signedUrl = await signStorageImagePath(
        adminClient,
        rec.image_storage_path ? String(rec.image_storage_path) : null,
      );
      return {
        ...mapListRequestRow(rec, items.length, signedUrl),
        items,
      };
    }),
  );

  return { schemaReady: true, requests };
}

export async function listAdminListRequests(statusFilter?: string): Promise<{
  schemaReady: boolean;
  requests: ListRequestSummary[];
}> {
  const supabase = await createClient();
  await requireAdmin(supabase);
  const adminClient = createAdminClient();

  let query = adminClient
    .from('list_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter);
  }

  const { data: rows, error } = await query;
  if (error) {
    if (isListTableMissingError(error)) {
      return { schemaReady: false, requests: [] };
    }
    throw new Error(error.message);
  }

  const listIds = (rows ?? []).map((r) => String(r.id));
  const { data: countRows } = listIds.length
    ? await adminClient
        .from('list_request_items')
        .select('list_request_id')
        .in('list_request_id', listIds)
    : { data: [] };

  const counts = new Map<string, number>();
  for (const r of countRows ?? []) {
    const key = String(r.list_request_id);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const requests = await Promise.all(
    (rows ?? []).map(async (row) => {
      const rec = row as Record<string, unknown>;
      const signedUrl = await signStorageImagePath(
        adminClient,
        rec.image_storage_path ? String(rec.image_storage_path) : null,
      );
      return mapListRequestRow(rec, counts.get(String(rec.id)) ?? 0, signedUrl);
    }),
  );

  return { schemaReady: true, requests };
}

export async function getAdminListRequestDetail(
  id: string,
): Promise<{ schemaReady: boolean; detail: ListRequestDetail | null }> {
  const supabase = await createClient();
  await requireAdmin(supabase);
  const adminClient = createAdminClient();

  const { data: row, error } = await adminClient
    .from('list_requests')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    if (isListTableMissingError(error)) {
      return { schemaReady: false, detail: null };
    }
    throw new Error(error.message);
  }
  if (!row) {
    return { schemaReady: true, detail: null };
  }

  const { data: itemRows } = await adminClient
    .from('list_request_items')
    .select('*')
    .eq('list_request_id', id)
    .order('sort_order', { ascending: true });

  const items = (itemRows ?? []).map((r) =>
    mapListRequestItemRow(r as Record<string, unknown>),
  );
  const signedUrl = await signStorageImagePath(
    adminClient,
    row.image_storage_path ? String(row.image_storage_path) : null,
  );

  return {
    schemaReady: true,
    detail: {
      ...mapListRequestRow(row as Record<string, unknown>, items.length, signedUrl),
      items,
    },
  };
}

export async function listCatalogVariantsForListPicker(): Promise<CatalogPickerVariant[]> {
  const supabase = await createClient();
  await requireAdmin(supabase);
  const adminClient = createAdminClient();

  const { data } = await adminClient
    .from('product_variants')
    .select('id, sku, title, price_paise, is_active, products!inner(name, is_active), inventory(available_qty)')
    .eq('is_active', true)
    .eq('products.is_active', true)
    .order('sku', { ascending: true })
    .limit(200);

  return (data ?? []).map((row) => {
    const product = row.products as unknown as { name?: string };
    const inv = Array.isArray(row.inventory)
      ? (row.inventory[0] as { available_qty?: number } | undefined)
      : (row.inventory as { available_qty?: number } | null | undefined);
    return {
      variantId: String(row.id),
      label: `${product?.name ?? 'Product'} — ${String(row.title)}`,
      sku: String(row.sku),
      pricePaise: Number(row.price_paise ?? 0),
      availableQty: Number(inv?.available_qty ?? 0),
    };
  });
}

export async function updateAdminListRequest(
  input: unknown,
): Promise<ListRequestDetail> {
  const supabase = await createClient();
  const adminUser = await requireAdmin(supabase);
  const parsed = adminUpdateListRequestSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid list update payload.',
    );
  }

  const adminClient = createAdminClient();
  const { listRequestId, status, paymentMethod, adminNotes, items } = parsed.data;

  const { data: existing, error: fetchErr } = await adminClient
    .from('list_requests')
    .select('id, user_id, status')
    .eq('id', listRequestId)
    .maybeSingle();

  if (fetchErr) {
    if (isListTableMissingError(fetchErr)) {
      throw new ValidationError('List requests migration has not been applied yet.');
    }
    throw new Error(fetchErr.message);
  }
  if (!existing) {
    throw new NotFoundError('Shopping list request not found.');
  }

  // Replace itemized rows so admin order matches latest saved list state cleanly.
  const { error: delErr } = await adminClient
    .from('list_request_items')
    .delete()
    .eq('list_request_id', listRequestId);
  if (delErr) {
    throw new ValidationError(delErr.message);
  }

  let computedTotalPaise = 0;
  if (items.length > 0) {
    const payload = items.map((item, idx) => {
      if (item.isAvailable) {
        computedTotalPaise += item.lineTotalPaise;
      }
      return {
        list_request_id: listRequestId,
        variant_id: item.variantId ?? null,
        item_name: item.itemName,
        quantity_text: item.quantityText,
        unit_price_paise: item.unitPricePaise,
        line_total_paise: item.lineTotalPaise,
        is_available: item.isAvailable,
        sort_order: idx,
      };
    });

    const { error: insertItemsErr } = await adminClient
      .from('list_request_items')
      .insert(payload);
    if (insertItemsErr) {
      throw new ValidationError(insertItemsErr.message);
    }
  } else {
    computedTotalPaise = parsed.data.quotedTotalPaise;
  }

  const finalTotalPaise =
    items.length > 0 ? computedTotalPaise : parsed.data.quotedTotalPaise;

  const { error: updateErr } = await adminClient
    .from('list_requests')
    .update({
      status,
      payment_method: paymentMethod,
      admin_notes: adminNotes || null,
      quoted_total_paise: finalTotalPaise,
    })
    .eq('id', listRequestId);

  if (updateErr) {
    throw new ValidationError(updateErr.message);
  }

  await adminClient.from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: 'list_request.update',
    entity_type: 'list_requests',
    entity_id: listRequestId,
    old_values: { status: existing.status },
    new_values: {
      status,
      payment_method: paymentMethod,
      quoted_total_paise: finalTotalPaise,
      item_count: items.length,
    },
  });

  revalidatePath('/admin/list-orders');
  revalidatePath(`/admin/list-orders/${listRequestId}`);
  if (existing.user_id) {
    revalidatePath('/account/lists');
  }

  const updated = await getAdminListRequestDetail(listRequestId);
  if (!updated.detail) {
    throw new NotFoundError('Updated list request could not be reloaded.');
  }
  return updated.detail;
}

export async function confirmCustomerListQuote(listRequestId: string) {
  const supabase = await createClient();
  const authUser = await requireAuth(supabase);
  const adminClient = createAdminClient();

  const { data: row, error } = await adminClient
    .from('list_requests')
    .select('id, user_id, status')
    .eq('id', listRequestId)
    .maybeSingle();

  if (error || !row || String(row.user_id) !== authUser.id) {
    throw new NotFoundError('Shopping list request not found.');
  }
  if (row.status !== 'quoted') {
    throw new ValidationError('Only quoted shopping lists can be confirmed.');
  }

  const { error: updateErr } = await adminClient
    .from('list_requests')
    .update({ status: 'confirmed' })
    .eq('id', listRequestId);

  if (updateErr) {
    throw new ValidationError(updateErr.message);
  }

  revalidatePath('/account/lists');
  revalidatePath('/admin/list-orders');
  revalidatePath(`/admin/list-orders/${listRequestId}`);
}
