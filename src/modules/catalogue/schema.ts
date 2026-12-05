import { z } from 'zod';
import { slugSchema } from '@/modules/categories/schema';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Normalizes browser-reported MIME types (e.g. `image/jpg` or empty string on Windows)
 * using the file extension as a fallback.
 */
export function normalizeImageMimeType(mimeType: string, fileName: string): string {
  const cleaned = mimeType.trim().toLowerCase();
  if (cleaned === 'image/jpg' || cleaned === 'image/pjpeg') {
    return 'image/jpeg';
  }
  if ((ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(cleaned)) {
    return cleaned;
  }

  const ext = fileName.trim().toLowerCase().split('.').pop();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return cleaned;
}

/**
 * Validates an image File in browser forms and returns a user-facing error or null.
 */
export function validateClientImageFile(file: File | null): string | null {
  if (!file) {
    return 'Select a JPEG, PNG, or WebP image file first.';
  }
  const normalizedMime = normalizeImageMimeType(file.type, file.name);
  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalizedMime)) {
    return 'Only JPEG (.jpg/.jpeg), PNG (.png), and WebP (.webp) images are supported.';
  }
  if (file.size <= 0) {
    return 'Selected image file is empty.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `Image is ${sizeMb} MB; maximum allowed size is 5 MB.`;
  }
  return null;
}

export const productInputSchema = z.object({
  categoryId: z.string().uuid('Select a valid category'),
  name: z
    .string()
    .trim()
    .min(2, 'Product name must be at least 2 characters')
    .max(200, 'Product name is too long'),
  slug: slugSchema,
  shortDescription: z.string().trim().max(400).optional().or(z.literal('')),
  description: z.string().trim().max(5000).optional().or(z.literal('')),
  brand: z.string().trim().max(120).optional().or(z.literal('')),
  hsnCode: z
    .string()
    .trim()
    .regex(/^[0-9]{4,8}$/, 'HSN code must be 4 to 8 digits')
    .optional()
    .or(z.literal('')),
  gstRateBps: z.coerce
    .number()
    .int()
    .min(0, 'GST rate cannot be negative')
    .max(2800, 'GST rate cannot exceed 28% (2800 bps)')
    .default(0),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  attributes: z.record(z.string(), z.string()).default({}),
});

export const variantInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    productId: z.string().uuid('Invalid product ID'),
    sku: z
      .string()
      .trim()
      .min(2, 'SKU must be at least 2 characters')
      .max(64, 'SKU must be at most 64 characters')
      .transform((s) => s.toUpperCase()),
    title: z
      .string()
      .trim()
      .min(1, 'Variant title is required')
      .max(120, 'Variant title is too long'),
    mrpPaise: z.coerce
      .number()
      .int('MRP must be a whole number in paise')
      .positive('MRP must be greater than zero'),
    pricePaise: z.coerce
      .number()
      .int('Selling price must be a whole number in paise')
      .positive('Selling price must be greater than zero'),
    weightGrams: z.coerce
      .number()
      .int()
      .positive('Weight must be positive')
      .nullable()
      .optional(),
    lengthCm: z.coerce.number().int().positive().nullable().optional(),
    widthCm: z.coerce.number().int().positive().nullable().optional(),
    heightCm: z.coerce.number().int().positive().nullable().optional(),
    barcode: z.string().trim().max(64).optional().or(z.literal('')),
    isDefault: z.boolean().default(false),
    isActive: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  })
  .refine((data) => data.pricePaise <= data.mrpPaise, {
    message: 'Selling price cannot exceed MRP',
    path: ['pricePaise'],
  });

export const createProductWithVariantSchema = productInputSchema.and(
  z
    .object({
      initialSku: z
        .string()
        .trim()
        .min(2, 'SKU must be at least 2 characters')
        .max(64)
        .transform((s) => s.toUpperCase()),
      initialVariantTitle: z.string().trim().min(1).max(120).default('Default'),
      initialMrpPaise: z.coerce.number().int().positive('MRP must be > 0'),
      initialPricePaise: z.coerce
        .number()
        .int()
        .positive('Selling price must be > 0'),
      initialWeightGrams: z.coerce.number().int().positive().nullable().optional(),
      initialStockQty: z.coerce.number().int().min(0).max(100000).default(0),
    })
    .refine((d) => d.initialPricePaise <= d.initialMrpPaise, {
      message: 'Selling price cannot exceed MRP',
      path: ['initialPricePaise'],
    }),
);

export const toggleProductStatusSchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean(),
});

export const imageUploadMetaSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().nullable().optional(),
  altText: z.string().trim().max(200).default(''),
  isPrimary: z.boolean().default(false),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES, {
    message: 'Only JPEG, PNG, and WebP images are supported',
  }),
  sizeBytes: z
    .number()
    .int()
    .positive('Image file cannot be empty')
    .max(MAX_IMAGE_BYTES, 'Image file must be 5 MB or smaller'),
});

export const catalogFilterSchema = z.object({
  q: z.string().trim().max(120).optional(),
  categorySlug: z.string().trim().max(120).optional(),
  attribute: z.string().trim().max(80).optional(),
  minPricePaise: z.coerce.number().int().min(0).optional(),
  maxPricePaise: z.coerce.number().int().min(0).optional(),
  inStockOnly: z.boolean().optional(),
  sort: z
    .enum(['featured', 'price-asc', 'price-desc', 'name-asc', 'newest'])
    .default('featured'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(12),
});
