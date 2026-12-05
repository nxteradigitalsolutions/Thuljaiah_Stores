import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { unstable_cache } from 'next/cache';
import { STORE_PRODUCTS } from '@/data/storefront-catalog';
import { CACHE_TAGS, revalidateCatalogTags } from '@/lib/cache';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  createPublicClient,
  isSupabasePublicConfigured,
} from '@/lib/supabase/public';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/modules/auth/service';
import {
  fetchAdminProductDetailFromDb,
  fetchAllActiveProductsFromDb,
  fetchLiveInventoryMap,
  fetchProductSlugById,
  filterAndPaginateProducts,
  findVariantIdBySku,
  queryAdminProductsFromDb,
} from '@/modules/catalogue/repository';
import {
  catalogFilterSchema,
  createProductWithVariantSchema,
  imageUploadMetaSchema,
  normalizeImageMimeType,
  productInputSchema,
  toggleProductStatusSchema,
  variantInputSchema,
} from '@/modules/catalogue/schema';
import type {
  AdminProductDetail,
  AdminProductImageDetail,
  AdminProductListItem,
  AdminVariantDetail,
  PaginatedResult,
  PublicCatalogQuery,
  PublicProductDTO,
  SearchSuggestionItem,
} from '@/modules/catalogue/types';

function resolveAuditClient(fallback: SupabaseClient): SupabaseClient {
  try {
    return createAdminClient();
  } catch {
    return fallback;
  }
}

const getCachedPublicProducts = unstable_cache(
  async (): Promise<PublicProductDTO[]> => {
    if (!isSupabasePublicConfigured()) {
      return STORE_PRODUCTS;
    }
    const supabase = createPublicClient();
    return fetchAllActiveProductsFromDb(supabase);
  },
  ['public-products-list'],
  { tags: [CACHE_TAGS.products], revalidate: 300 },
);

export async function listFeaturedPublicProducts(): Promise<PublicProductDTO[]> {
  const products = await getCachedPublicProducts();
  const featured = products.filter((p) => p.isFeatured);
  return hydrateLiveAvailability(featured);
}

export async function listNewArrivalPublicProducts(
  limit = 4,
): Promise<PublicProductDTO[]> {
  const products = await getCachedPublicProducts();
  const sorted = [...products]
    .sort((a, b) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tB - tA;
    })
    .slice(0, limit);
  return hydrateLiveAvailability(sorted);
}

export async function listAllActivePublicProducts(): Promise<PublicProductDTO[]> {
  const products = await getCachedPublicProducts();
  return hydrateLiveAvailability(products);
}

export async function listSearchSuggestionItems(): Promise<
  SearchSuggestionItem[]
> {
  const products = await getCachedPublicProducts();
  return products.map((product) => {
    const defVariant =
      product.variants.find((v) => v.isDefault) ?? product.variants[0];
    const primaryImg =
      product.images.find((i) => i.isPrimary) ?? product.images[0];
    return {
      slug: product.slug,
      name: product.name,
      categoryName: product.categoryName,
      categorySlug: product.categorySlug,
      pricePaise: defVariant?.pricePaise ?? 0,
      imageUrl: primaryImg?.url ?? '/images/products/quality-seal.svg',
    };
  });
}

export async function searchPublicProducts(
  rawQuery: PublicCatalogQuery,
): Promise<PaginatedResult<PublicProductDTO>> {
  const parsed = catalogFilterSchema.safeParse(rawQuery);
  const filters = parsed.success
    ? parsed.data
    : { sort: 'featured' as const, page: 1, pageSize: 12 };

  const allProducts = await getCachedPublicProducts();
  const hydrated = await hydrateLiveAvailability(allProducts);
  return filterAndPaginateProducts(hydrated, filters);
}

export async function getPublicProductBySlug(
  slug: string,
): Promise<PublicProductDTO | null> {
  const getCachedProduct = unstable_cache(
    async (): Promise<PublicProductDTO | null> => {
      const products = await getCachedPublicProducts();
      return products.find((p) => p.slug === slug) ?? null;
    },
    ['public-product-by-slug', slug],
    {
      tags: [CACHE_TAGS.products, CACHE_TAGS.productBySlug(slug)],
      revalidate: 300,
    },
  );

  const product = await getCachedProduct();
  if (!product) return null;

  const [hydrated] = await hydrateLiveAvailability([product]);
  return hydrated ?? product;
}

async function hydrateLiveAvailability(
  products: PublicProductDTO[],
): Promise<PublicProductDTO[]> {
  if (!isSupabasePublicConfigured() || products.length === 0) {
    return products;
  }

  try {
    const supabase = createPublicClient();
    const variantIds = products.flatMap((p) => p.variants.map((v) => v.id));
    const liveMap = await fetchLiveInventoryMap(supabase, variantIds);
    if (liveMap.size === 0) return products;

    return products.map((product) => ({
      ...product,
      variants: product.variants.map((variant) => ({
        ...variant,
        availableQty: liveMap.has(variant.id)
          ? (liveMap.get(variant.id) ?? variant.availableQty)
          : variant.availableQty,
      })),
    }));
  } catch {
    return products;
  }
}

export async function listAdminProducts(
  params: { page?: number; pageSize?: number; q?: string; status?: 'all' | 'active' | 'inactive' },
  client?: SupabaseClient,
): Promise<PaginatedResult<AdminProductListItem>> {
  const supabase = client ?? (await createClient());
  await requireAdmin(supabase);

  return queryAdminProductsFromDb(supabase, {
    page: Math.max(1, params.page ?? 1),
    pageSize: Math.min(50, Math.max(1, params.pageSize ?? 20)),
    q: params.q,
    status: params.status ?? 'all',
  });
}

export async function getAdminProductDetail(
  productId: string,
  client?: SupabaseClient,
): Promise<AdminProductDetail | null> {
  const supabase = client ?? (await createClient());
  await requireAdmin(supabase);
  return fetchAdminProductDetailFromDb(supabase, productId);
}

export async function createProductWithInitialVariant(
  rawInput: unknown,
  client?: SupabaseClient,
): Promise<{ id: string; slug: string }> {
  const supabase = client ?? (await createClient());
  const adminUser = await requireAdmin(supabase);

  const parsed = createProductWithVariantSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid product details.',
    );
  }

  const input = parsed.data;

  // Check duplicate SKU before inserting product
  const existingSkuId = await findVariantIdBySku(supabase, input.initialSku);
  if (existingSkuId) {
    throw new ConflictError(`SKU "${input.initialSku}" already exists.`);
  }

  const { data: product, error: prodError } = await supabase
    .from('products')
    .insert({
      category_id: input.categoryId,
      name: input.name,
      slug: input.slug,
      short_description: input.shortDescription || null,
      description: input.description || null,
      brand: input.brand || null,
      hsn_code: input.hsnCode || null,
      gst_rate_bps: input.gstRateBps,
      is_featured: input.isFeatured,
      is_active: input.isActive,
      attributes: input.attributes ?? {},
    })
    .select('id, slug')
    .single();

  if (prodError || !product) {
    if (prodError?.code === '23505') {
      throw new ConflictError(`Product slug "${input.slug}" already exists.`);
    }
    throw new ValidationError(prodError?.message ?? 'Failed to create product.');
  }

  const { data: variant, error: varError } = await supabase
    .from('product_variants')
    .insert({
      product_id: product.id,
      sku: input.initialSku,
      title: input.initialVariantTitle,
      mrp_paise: input.initialMrpPaise,
      price_paise: input.initialPricePaise,
      weight_grams: input.initialWeightGrams ?? null,
      is_default: true,
      is_active: true,
      sort_order: 0,
    })
    .select('id')
    .single();

  if (varError || !variant) {
    // Roll back orphan product row if initial variant failed
    await supabase.from('products').delete().eq('id', product.id);
    if (varError?.code === '23505') {
      throw new ConflictError(`SKU "${input.initialSku}" already exists.`);
    }
    throw new ValidationError(varError?.message ?? 'Failed to create initial variant.');
  }

  if (input.initialStockQty > 0) {
    const { error: stockError } = await supabase.rpc('adjust_inventory', {
      p_variant_id: variant.id,
      p_qty_delta: input.initialStockQty,
      p_movement_type: 'restock',
      p_reason: 'Initial product launch stock',
    });
    if (stockError) {
      throw new ValidationError(stockError.message);
    }
  }

  await resolveAuditClient(supabase).from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: 'product.create',
    entity_type: 'products',
    entity_id: product.id,
    new_values: {
      name: input.name,
      slug: input.slug,
      sku: input.initialSku,
      price_paise: input.initialPricePaise,
    },
  });

  revalidateCatalogTags(
    [CACHE_TAGS.products, CACHE_TAGS.categories, CACHE_TAGS.productBySlug(product.slug)],
    ['/', '/products', `/products/${product.slug}`, '/admin/products'],
  );

  return { id: product.id, slug: product.slug };
}

export async function updateProduct(
  productId: string,
  rawInput: unknown,
  client?: SupabaseClient,
): Promise<{ id: string; slug: string }> {
  const supabase = client ?? (await createClient());
  const adminUser = await requireAdmin(supabase);

  const parsed = productInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid product update payload.',
    );
  }

  const input = parsed.data;
  const previousSlug = await fetchProductSlugById(supabase, productId);
  if (!previousSlug) {
    throw new NotFoundError('Product not found.');
  }

  const { data: updated, error } = await supabase
    .from('products')
    .update({
      category_id: input.categoryId,
      name: input.name,
      slug: input.slug,
      short_description: input.shortDescription || null,
      description: input.description || null,
      brand: input.brand || null,
      hsn_code: input.hsnCode || null,
      gst_rate_bps: input.gstRateBps,
      is_featured: input.isFeatured,
      is_active: input.isActive,
      attributes: input.attributes ?? {},
    })
    .eq('id', productId)
    .select('id, slug')
    .single();

  if (error || !updated) {
    if (error?.code === '23505') {
      throw new ConflictError(`Product slug "${input.slug}" already exists.`);
    }
    throw new ValidationError(error?.message ?? 'Failed to update product.');
  }

  await resolveAuditClient(supabase).from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: 'product.update',
    entity_type: 'products',
    entity_id: productId,
    new_values: { name: input.name, slug: input.slug, is_active: input.isActive },
  });

  revalidateCatalogTags(
    [
      CACHE_TAGS.products,
      CACHE_TAGS.categories,
      CACHE_TAGS.productBySlug(previousSlug),
      CACHE_TAGS.productBySlug(updated.slug),
    ],
    ['/', '/products', `/products/${previousSlug}`, `/products/${updated.slug}`, '/admin/products'],
  );

  return { id: updated.id, slug: updated.slug };
}

export async function toggleProductStatus(
  rawInput: unknown,
  client?: SupabaseClient,
): Promise<{ id: string; isActive: boolean }> {
  const supabase = client ?? (await createClient());
  const adminUser = await requireAdmin(supabase);

  const parsed = toggleProductStatusSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError('Invalid product status request.');
  }

  const { data: updated, error } = await supabase
    .from('products')
    .update({ is_active: parsed.data.isActive })
    .eq('id', parsed.data.id)
    .select('id, slug, is_active')
    .single();

  if (error || !updated) {
    throw new NotFoundError('Product not found.');
  }

  await resolveAuditClient(supabase).from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: parsed.data.isActive ? 'product.activate' : 'product.deactivate',
    entity_type: 'products',
    entity_id: updated.id,
    new_values: { is_active: updated.is_active },
  });

  revalidateCatalogTags(
    [CACHE_TAGS.products, CACHE_TAGS.productBySlug(updated.slug)],
    ['/', '/products', `/products/${updated.slug}`, '/admin/products'],
  );

  return { id: updated.id, isActive: updated.is_active };
}

export async function saveProductVariant(
  rawInput: unknown,
  client?: SupabaseClient,
): Promise<AdminVariantDetail> {
  const supabase = client ?? (await createClient());
  const adminUser = await requireAdmin(supabase);

  const parsed = variantInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid variant details.',
    );
  }

  const input = parsed.data;
  const duplicateId = await findVariantIdBySku(supabase, input.sku, input.id);
  if (duplicateId) {
    throw new ConflictError(`SKU "${input.sku}" is already assigned to another variant.`);
  }

  if (input.isDefault) {
    await supabase
      .from('product_variants')
      .update({ is_default: false })
      .eq('product_id', input.productId)
      .eq('is_default', true);
  }

  const payload = {
    product_id: input.productId,
    sku: input.sku,
    title: input.title,
    mrp_paise: input.mrpPaise,
    price_paise: input.pricePaise,
    weight_grams: input.weightGrams ?? null,
    length_cm: input.lengthCm ?? null,
    width_cm: input.widthCm ?? null,
    height_cm: input.heightCm ?? null,
    barcode: input.barcode || null,
    is_default: input.isDefault,
    is_active: input.isActive,
    sort_order: input.sortOrder,
  };

  let savedRow: Record<string, unknown> | null = null;
  if (input.id) {
    const { data, error } = await supabase
      .from('product_variants')
      .update(payload)
      .eq('id', input.id)
      .eq('product_id', input.productId)
      .select('*')
      .single();
    if (error || !data) {
      if (error?.code === '23505') {
        throw new ConflictError(`SKU "${input.sku}" already exists.`);
      }
      throw new ValidationError(error?.message ?? 'Failed to update variant.');
    }
    savedRow = data;
  } else {
    const { data, error } = await supabase
      .from('product_variants')
      .insert(payload)
      .select('*')
      .single();
    if (error || !data) {
      if (error?.code === '23505') {
        throw new ConflictError(`SKU "${input.sku}" already exists.`);
      }
      throw new ValidationError(error?.message ?? 'Failed to create variant.');
    }
    savedRow = data;
  }

  if (!savedRow) {
    throw new ValidationError('Failed to save variant.');
  }

  const slug = await fetchProductSlugById(supabase, input.productId);
  await resolveAuditClient(supabase).from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: input.id ? 'variant.update' : 'variant.create',
    entity_type: 'product_variants',
    entity_id: String(savedRow.id),
    new_values: {
      sku: input.sku,
      mrp_paise: input.mrpPaise,
      price_paise: input.pricePaise,
    },
  });

  revalidateCatalogTags(
    [
      CACHE_TAGS.products,
      ...(slug ? [CACHE_TAGS.productBySlug(slug)] : []),
    ],
    ['/', '/products', ...(slug ? [`/products/${slug}`] : []), `/admin/products/${input.productId}`],
  );

  return {
    id: String(savedRow.id),
    productId: input.productId,
    sku: String(savedRow.sku),
    title: String(savedRow.title),
    mrpPaise: Number(savedRow.mrp_paise),
    pricePaise: Number(savedRow.price_paise),
    weightGrams: (savedRow.weight_grams as number | null) ?? null,
    lengthCm: (savedRow.length_cm as number | null) ?? null,
    widthCm: (savedRow.width_cm as number | null) ?? null,
    heightCm: (savedRow.height_cm as number | null) ?? null,
    barcode: (savedRow.barcode as string | null) ?? null,
    isDefault: Boolean(savedRow.is_default),
    isActive: Boolean(savedRow.is_active),
    sortOrder: Number(savedRow.sort_order ?? 0),
    stockQty: 0,
    reservedQty: 0,
    availableQty: 0,
    lowStockThreshold: 5,
  };
}

function extensionFromMime(mime: string): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

async function optimizeProductImage(
  fileBytes: Uint8Array,
  mimeType: string,
): Promise<{ bytes: Uint8Array; mimeType: string }> {
  try {
    const { default: sharp } = await import('sharp');
    const base = sharp(Buffer.from(fileBytes)).rotate().resize({
      width: 1200,
      height: 1200,
      fit: 'inside',
      withoutEnlargement: true,
    });

    let targetMime = mimeType;
    let outputBuffer: Buffer;

    if (mimeType === 'image/webp') {
      outputBuffer = await base.webp({ quality: 82 }).toBuffer();
    } else if (mimeType === 'image/png') {
      if (fileBytes.byteLength > 150 * 1024) {
        targetMime = 'image/webp';
        outputBuffer = await base.webp({ quality: 82 }).toBuffer();
      } else {
        outputBuffer = await base
          .png({ compressionLevel: 9, palette: true })
          .toBuffer();
      }
    } else {
      targetMime = 'image/jpeg';
      outputBuffer = await base.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    }

    if (outputBuffer.byteLength > 0 && outputBuffer.byteLength < fileBytes.byteLength) {
      return { bytes: new Uint8Array(outputBuffer), mimeType: targetMime };
    }
  } catch {
    // Fall back to original bytes if image decoding fails (e.g. unit-test buffers).
  }

  return { bytes: fileBytes, mimeType };
}

export async function uploadProductImage(
  params: {
    productId: string;
    variantId?: string | null;
    altText?: string;
    isPrimary?: boolean;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    fileBytes: Uint8Array;
  },
  client?: SupabaseClient,
): Promise<AdminProductImageDetail> {
  const supabase = client ?? (await createClient());
  const adminUser = await requireAdmin(supabase);
  const storageAndDbClient = resolveAuditClient(supabase);
  const normalizedMime = normalizeImageMimeType(params.mimeType, params.fileName);

  const parsedMeta = imageUploadMetaSchema.safeParse({
    productId: params.productId,
    variantId: params.variantId ?? null,
    altText: params.altText ?? '',
    isPrimary: params.isPrimary ?? false,
    mimeType: normalizedMime,
    sizeBytes: params.sizeBytes,
  });

  if (!parsedMeta.success) {
    throw new ValidationError(
      parsedMeta.error.issues[0]?.message ?? 'Invalid image upload request.',
    );
  }

  const optimized = await optimizeProductImage(
    params.fileBytes,
    parsedMeta.data.mimeType,
  );
  const ext = extensionFromMime(optimized.mimeType);
  const storagePath = `products/${parsedMeta.data.productId}/${randomUUID()}.${ext}`;

  const { error: uploadError } = await storageAndDbClient.storage
    .from('product-images')
    .upload(storagePath, optimized.bytes, {
      contentType: optimized.mimeType,
      upsert: false,
    });

  if (uploadError) {
    throw new ValidationError(`Image upload failed: ${uploadError.message}`);
  }

  const { data: publicUrlData } = storageAndDbClient.storage
    .from('product-images')
    .getPublicUrl(storagePath);

  if (parsedMeta.data.isPrimary) {
    await storageAndDbClient
      .from('product_images')
      .update({ is_primary: false })
      .eq('product_id', parsedMeta.data.productId)
      .eq('is_primary', true);
  }

  const { data: imgRow, error: insertError } = await storageAndDbClient
    .from('product_images')
    .insert({
      product_id: parsedMeta.data.productId,
      variant_id: parsedMeta.data.variantId ?? null,
      storage_path: storagePath,
      url: publicUrlData.publicUrl,
      alt_text: parsedMeta.data.altText,
      is_primary: parsedMeta.data.isPrimary,
      sort_order: 0,
    })
    .select('*')
    .single();

  if (insertError || !imgRow) {
    await storageAndDbClient.storage.from('product-images').remove([storagePath]);
    throw new ValidationError(insertError?.message ?? 'Failed to save image metadata.');
  }

  const slug = await fetchProductSlugById(storageAndDbClient, parsedMeta.data.productId);
  await storageAndDbClient.from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: 'product_image.upload',
    entity_type: 'product_images',
    entity_id: imgRow.id,
    new_values: { storage_path: storagePath, is_primary: parsedMeta.data.isPrimary },
  });

  revalidateCatalogTags(
    [
      CACHE_TAGS.products,
      ...(slug ? [CACHE_TAGS.productBySlug(slug)] : []),
    ],
    ['/', '/products', ...(slug ? [`/products/${slug}`] : []), `/admin/products/${parsedMeta.data.productId}`],
  );

  return {
    id: imgRow.id,
    productId: imgRow.product_id,
    variantId: imgRow.variant_id,
    storagePath: imgRow.storage_path,
    url: imgRow.url,
    altText: imgRow.alt_text,
    sortOrder: imgRow.sort_order,
    isPrimary: imgRow.is_primary,
  };
}

export async function deleteProductImage(
  imageId: string,
  client?: SupabaseClient,
): Promise<void> {
  const supabase = client ?? (await createClient());
  const adminUser = await requireAdmin(supabase);
  const storageAndDbClient = resolveAuditClient(supabase);

  const { data: existing, error: fetchError } = await storageAndDbClient
    .from('product_images')
    .select('id, product_id, storage_path')
    .eq('id', imageId)
    .maybeSingle();

  if (fetchError || !existing) {
    throw new NotFoundError('Product image not found.');
  }

  const { error: deleteError } = await storageAndDbClient
    .from('product_images')
    .delete()
    .eq('id', imageId);

  if (deleteError) {
    throw new ValidationError(deleteError.message);
  }

  if (existing.storage_path && !existing.storage_path.startsWith('/')) {
    await storageAndDbClient.storage.from('product-images').remove([existing.storage_path]);
  }

  const slug = await fetchProductSlugById(storageAndDbClient, existing.product_id);
  await storageAndDbClient.from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: 'product_image.delete',
    entity_type: 'product_images',
    entity_id: imageId,
    old_values: { storage_path: existing.storage_path },
  });

  revalidateCatalogTags(
    [
      CACHE_TAGS.products,
      ...(slug ? [CACHE_TAGS.productBySlug(slug)] : []),
    ],
    ['/', '/products', ...(slug ? [`/products/${slug}`] : []), `/admin/products/${existing.product_id}`],
  );
}
