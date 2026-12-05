import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORE_PRODUCTS } from '@/data/storefront-catalog';
import { ConflictError, ForbiddenError, UnauthorizedError, ValidationError } from '@/lib/errors';
import { filterAndPaginateProducts } from '@/modules/catalogue/repository';

const { revalidateTagMock, revalidatePathMock } = vi.hoisted(() => ({
  revalidateTagMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidateTag: revalidateTagMock,
  revalidatePath: revalidatePathMock,
  unstable_cache: <T extends (...args: unknown[]) => unknown>(fn: T) => fn,
}));

import {
  createCategory,
  updateCategory,
} from '@/modules/categories/service';
import {
  createProductWithInitialVariant,
  deleteProductImage,
  saveProductVariant,
  toggleProductStatus,
  updateProduct,
  uploadProductImage,
} from '@/modules/catalogue/service';
import {
  adjustInventoryStock,
  listAdminInventory,
  updateLowStockThreshold,
} from '@/modules/inventory/service';

const CAT_UUID = '11111111-1111-4111-8111-111111111101';
const PROD_UUID = '22222222-2222-4222-8222-222222222201';
const VAR_UUID = '33333333-3333-4333-8333-333333333301';
const IMG_UUID = '44444444-4444-4444-8444-444444444401';

interface MockDbOptions {
  user?: { id: string; email: string } | null;
  roles?: string[];
  existingSkuId?: string | null;
  existingSlug?: string | null;
  duplicateErrorOnInsert?: boolean;
  rpcError?: string | null;
}

function createCatalogMockClient(opts: MockDbOptions = {}) {
  const rpcSpy = vi.fn(async () => {
    if (opts.rpcError) {
      return { data: null, error: { message: opts.rpcError } };
    }
    return {
      data: {
        variant_id: VAR_UUID,
        stock_qty: 25,
        reserved_qty: 2,
        available_qty: 23,
      },
      error: null,
    };
  });

  const auditInserts: unknown[] = [];
  const storageUploadSpy = vi.fn(async () => ({ error: null }));
  const storageRemoveSpy = vi.fn(async () => ({ error: null }));

  function from(table: string) {
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let payload: Record<string, unknown> = {};
    const filters: Array<[string, unknown]> = [];

    const chain = {
      select: () => chain,
      insert: (data: Record<string, unknown>) => {
        op = 'insert';
        payload = data;
        if (table === 'audit_logs') {
          auditInserts.push(data);
        }
        return chain;
      },
      update: (data: Record<string, unknown>) => {
        op = 'update';
        payload = data;
        return chain;
      },
      delete: () => {
        op = 'delete';
        return chain;
      },
      eq: (col: string, val: unknown) => {
        filters.push([col, val]);
        return chain;
      },
      neq: () => chain,
      order: () => chain,
      maybeSingle: async () => {
        if (table === 'product_variants' && op === 'select') {
          return {
            data: opts.existingSkuId ? { id: opts.existingSkuId } : null,
            error: null,
          };
        }
        if (table === 'products' && op === 'select') {
          return {
            data: opts.existingSlug === null ? null : { slug: opts.existingSlug ?? 'old-slug' },
            error: null,
          };
        }
        if (table === 'product_images' && op === 'select') {
          return {
            data: { id: IMG_UUID, product_id: PROD_UUID, storage_path: 'products/p/a.webp' },
            error: null,
          };
        }
        return { data: null, error: null };
      },
      single: async () => {
        if (opts.duplicateErrorOnInsert && op === 'insert') {
          return { data: null, error: { code: '23505', message: 'duplicate key value' } };
        }
        if (table === 'categories') {
          return {
            data: {
              id: CAT_UUID,
              parent_id: payload.parent_id ?? null,
              name: payload.name ?? 'Puja Items',
              slug: payload.slug ?? 'puja-items',
              description: payload.description ?? null,
              image_url: null,
              sort_order: payload.sort_order ?? 0,
              is_active: payload.is_active ?? true,
              created_at: '2026-11-25T00:00:00Z',
              updated_at: '2026-11-25T00:00:00Z',
            },
            error: null,
          };
        }
        if (table === 'products') {
          return {
            data: {
              id: PROD_UUID,
              slug: String(payload.slug ?? 'bhimseni-camphor'),
              is_active: payload.is_active ?? true,
            },
            error: null,
          };
        }
        if (table === 'product_variants') {
          return {
            data: {
              id: VAR_UUID,
              product_id: PROD_UUID,
              sku: payload.sku ?? 'PUJA-CAM-100G',
              title: payload.title ?? '100g Jar',
              mrp_paise: payload.mrp_paise ?? 19900,
              price_paise: payload.price_paise ?? 16500,
              is_default: payload.is_default ?? true,
              is_active: payload.is_active ?? true,
              sort_order: 0,
            },
            error: null,
          };
        }
        if (table === 'product_images') {
          return {
            data: {
              id: IMG_UUID,
              product_id: PROD_UUID,
              variant_id: null,
              storage_path: payload.storage_path,
              url: payload.url,
              alt_text: payload.alt_text ?? '',
              sort_order: 0,
              is_primary: payload.is_primary ?? false,
            },
            error: null,
          };
        }
        return { data: null, error: null };
      },
      then: (resolve: (val: { data: unknown; error: null }) => void) => {
        if (table === 'user_roles') {
          return resolve({
            data: (opts.roles ?? []).map((role) => ({ role })),
            error: null,
          });
        }
        return resolve({ data: [], error: null });
      },
    };

    return chain;
  }

  return {
    client: {
      auth: {
        getUser: async () => ({
          data: { user: opts.user ?? null },
          error: null,
        }),
      },
      from,
      rpc: rpcSpy,
      storage: {
        from: () => ({
          upload: storageUploadSpy,
          remove: storageRemoveSpy,
          getPublicUrl: (path: string) => ({
            data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/product-images/${path}` },
          }),
        }),
      },
    } as unknown as Parameters<typeof createCategory>[1],
    spies: {
      rpcSpy,
      auditInserts,
      storageUploadSpy,
      storageRemoveSpy,
    },
  };
}

describe('Product Catalogue, Inventory & Authorization Tests', () => {
  beforeEach(() => {
    revalidateTagMock.mockReset();
    revalidatePathMock.mockReset();
  });

  describe('1. Unauthorized access prevention', () => {
    it('blocks unauthenticated requests across category, product, image, and inventory operations', async () => {
      const { client } = createCatalogMockClient({ user: null });

      await expect(
        createCategory({ name: 'Puja', slug: 'puja' }, client),
      ).rejects.toBeInstanceOf(UnauthorizedError);
      await expect(
        createProductWithInitialVariant({}, client),
      ).rejects.toBeInstanceOf(UnauthorizedError);
      await expect(
        adjustInventoryStock({}, client),
      ).rejects.toBeInstanceOf(UnauthorizedError);
      await expect(listAdminInventory({}, client)).rejects.toBeInstanceOf(
        UnauthorizedError,
      );
    });

    it('blocks authenticated non-admin customer from all admin mutations', async () => {
      const { client } = createCatalogMockClient({
        user: { id: 'cust-1', email: 'customer@example.in' },
        roles: ['customer'],
      });

      await expect(
        createCategory({ name: 'Puja', slug: 'puja' }, client),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(
        updateCategory(CAT_UUID, { name: 'Puja', slug: 'puja' }, client),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(
        updateProduct(PROD_UUID, {}, client),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(
        toggleProductStatus({ id: PROD_UUID, isActive: false }, client),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(saveProductVariant({}, client)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      await expect(
        uploadProductImage(
          {
            productId: PROD_UUID,
            fileName: 'a.webp',
            mimeType: 'image/webp',
            sizeBytes: 1024,
            fileBytes: new Uint8Array([1, 2, 3]),
          },
          client,
        ),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(deleteProductImage(IMG_UUID, client)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      await expect(
        adjustInventoryStock(
          {
            variantId: VAR_UUID,
            qtyDelta: 10,
            movementType: 'restock',
            reason: 'Unauthorized try',
          },
          client,
        ),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  describe('2. Product CRUD, SKU uniqueness, pricing & cache revalidation', () => {
    it('creates product with initial variant, audits action, and revalidates cache tags', async () => {
      const { client, spies } = createCatalogMockClient({
        user: { id: 'admin-1', email: 'owner@thuljaiahstores.in' },
        roles: ['customer', 'admin'],
      });

      const created = await createProductWithInitialVariant(
        {
          categoryId: CAT_UUID,
          name: 'Pure Bhimseni Camphor',
          slug: 'pure-bhimseni-camphor',
          gstRateBps: 1800,
          isFeatured: true,
          isActive: true,
          initialSku: 'puja-cam-100g',
          initialVariantTitle: '100g Jar',
          initialMrpPaise: 19900,
          initialPricePaise: 16500,
          initialStockQty: 25,
        },
        client,
      );

      expect(created).toEqual({ id: PROD_UUID, slug: 'pure-bhimseni-camphor' });
      expect(spies.rpcSpy).toHaveBeenCalledWith('adjust_inventory', {
        p_variant_id: VAR_UUID,
        p_qty_delta: 25,
        p_movement_type: 'restock',
        p_reason: 'Initial product launch stock',
      });
      expect(spies.auditInserts.length).toBe(1);
      expect(revalidateTagMock).toHaveBeenCalledWith('products', { expire: 0 });
    });

    it('prevents duplicate SKUs on product creation and variant creation', async () => {
      const { client } = createCatalogMockClient({
        user: { id: 'admin-1', email: 'owner@thuljaiahstores.in' },
        roles: ['admin'],
        existingSkuId: 'existing-var-id',
      });

      await expect(
        createProductWithInitialVariant(
          {
            categoryId: CAT_UUID,
            name: 'Duplicate SKU Item',
            slug: 'duplicate-sku-item',
            initialSku: 'PUJA-CAM-100G',
            initialMrpPaise: 19900,
            initialPricePaise: 16500,
          },
          client,
        ),
      ).rejects.toBeInstanceOf(ConflictError);

      await expect(
        saveProductVariant(
          {
            productId: PROD_UUID,
            sku: 'PUJA-CAM-100G',
            title: '100g Jar',
            mrpPaise: 19900,
            pricePaise: 16500,
          },
          client,
        ),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('rejects selling price higher than MRP and invalid GST rates', async () => {
      const { client } = createCatalogMockClient({
        user: { id: 'admin-1', email: 'owner@thuljaiahstores.in' },
        roles: ['admin'],
      });

      await expect(
        saveProductVariant(
          {
            productId: PROD_UUID,
            sku: 'PUJA-NEW-1',
            title: '100g',
            mrpPaise: 15000,
            pricePaise: 18000,
          },
          client,
        ),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        updateProduct(
          PROD_UUID,
          {
            categoryId: CAT_UUID,
            name: 'Camphor',
            slug: 'camphor',
            gstRateBps: 5000,
          },
          client,
        ),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('updates, deactivates products and revalidates relevant tags', async () => {
      const { client } = createCatalogMockClient({
        user: { id: 'admin-1', email: 'owner@thuljaiahstores.in' },
        roles: ['admin'],
        existingSlug: 'old-camphor',
      });

      await updateProduct(
        PROD_UUID,
        {
          categoryId: CAT_UUID,
          name: 'Updated Camphor',
          slug: 'updated-camphor',
          gstRateBps: 1800,
          isActive: true,
        },
        client,
      );

      expect(revalidateTagMock).toHaveBeenCalledWith('product:old-camphor', {
        expire: 0,
      });

      const toggled = await toggleProductStatus(
        { id: PROD_UUID, isActive: false },
        client,
      );
      expect(toggled.isActive).toBe(false);
    });

    it('validates image MIME type and max 5MB size before uploading to Supabase Storage', async () => {
      const { client, spies } = createCatalogMockClient({
        user: { id: 'admin-1', email: 'owner@thuljaiahstores.in' },
        roles: ['admin'],
      });

      await expect(
        uploadProductImage(
          {
            productId: PROD_UUID,
            fileName: 'script.svg',
            mimeType: 'image/svg+xml',
            sizeBytes: 512,
            fileBytes: new Uint8Array([1]),
          },
          client,
        ),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        uploadProductImage(
          {
            productId: PROD_UUID,
            fileName: 'huge.png',
            mimeType: 'image/png',
            sizeBytes: 6 * 1024 * 1024,
            fileBytes: new Uint8Array([1]),
          },
          client,
        ),
      ).rejects.toBeInstanceOf(ValidationError);

      const uploaded = await uploadProductImage(
        {
          productId: PROD_UUID,
          altText: 'Pure Camphor Jar',
          isPrimary: true,
          fileName: 'camphor.webp',
          mimeType: 'image/webp',
          sizeBytes: 2048,
          fileBytes: new Uint8Array([1, 2, 3]),
        },
        client,
      );

      expect(spies.storageUploadSpy).toHaveBeenCalledTimes(1);
      expect(uploaded.url).toContain('product-images/products/');

      const jpgNormalized = await uploadProductImage(
        {
          productId: PROD_UUID,
          altText: 'Turmeric Pack',
          isPrimary: false,
          fileName: 'turmeric.jpg',
          mimeType: 'image/jpg',
          sizeBytes: 2048,
          fileBytes: new Uint8Array([1, 2, 3]),
        },
        client,
      );

      expect(spies.storageUploadSpy).toHaveBeenCalledTimes(2);
      expect(jpgNormalized.storagePath.endsWith('.jpg')).toBe(true);
    });
  });

  describe('3. Inventory updates & constraints', () => {
    it('executes atomic adjust_inventory RPC and revalidates product cache', async () => {
      const { client, spies } = createCatalogMockClient({
        user: { id: 'admin-1', email: 'owner@thuljaiahstores.in' },
        roles: ['admin'],
      });

      const res = await adjustInventoryStock(
        {
          variantId: VAR_UUID,
          qtyDelta: 15,
          movementType: 'restock',
          reason: 'Festive inventory replenishment',
        },
        client,
      );

      expect(res.stockQty).toBe(25);
      expect(res.availableQty).toBe(23);
      expect(spies.rpcSpy).toHaveBeenCalledTimes(1);
      expect(revalidateTagMock).toHaveBeenCalledWith('products', { expire: 0 });
    });

    it('rejects zero delta, short reason, negative threshold, and maps reserved-stock conflicts', async () => {
      const { client } = createCatalogMockClient({
        user: { id: 'admin-1', email: 'owner@thuljaiahstores.in' },
        roles: ['admin'],
      });

      await expect(
        adjustInventoryStock(
          {
            variantId: VAR_UUID,
            qtyDelta: 0,
            movementType: 'adjustment',
            reason: 'Zero check',
          },
          client,
        ),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        updateLowStockThreshold(
          { variantId: VAR_UUID, lowStockThreshold: -1 },
          client,
        ),
      ).rejects.toBeInstanceOf(ValidationError);

      const conflictClient = createCatalogMockClient({
        user: { id: 'admin-1', email: 'owner@thuljaiahstores.in' },
        roles: ['admin'],
        rpcError: 'CONFLICT: Cannot reduce stock below active reserved quantity (2)',
      }).client;

      await expect(
        adjustInventoryStock(
          {
            variantId: VAR_UUID,
            qtyDelta: -100,
            movementType: 'adjustment',
            reason: 'Damaged stock write-off',
          },
          conflictClient,
        ),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });

  describe('4. Customer catalog search, filter, sort & pagination', () => {
    it('filters by category, search query, price ceiling, sorts, and paginates', () => {
      const filtered = filterAndPaginateProducts(STORE_PRODUCTS, {
        categorySlug: 'puja-items',
        maxPricePaise: 30000,
        sort: 'price-asc',
        page: 1,
        pageSize: 2,
      });

      expect(filtered.totalCount).toBe(2);
      expect(filtered.items.length).toBe(2);
      expect(filtered.items[0]?.slug).toBe('mysore-sandalwood-agarbatti');
      expect(filtered.items[1]?.slug).toBe('pure-bhimseni-camphor');

      const searchMatch = filterAndPaginateProducts(STORE_PRODUCTS, {
        q: 'ashwagandha',
        page: 1,
        pageSize: 6,
      });
      expect(searchMatch.totalCount).toBe(1);
      expect(searchMatch.items[0]?.slug).toBe('organic-ashwagandha-churna');
    });
  });
});
