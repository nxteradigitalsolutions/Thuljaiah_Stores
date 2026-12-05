import { z } from 'zod';

export const ORDER_STATUS_VALUES = [
  'pending_payment',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'expired',
  'refunded',
] as const;

export const PAYMENT_STATUS_VALUES = [
  'pending',
  'paid',
  'cod_pending',
  'failed',
  'partially_refunded',
  'refunded',
] as const;

export const adminOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(ORDER_STATUS_VALUES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUS_VALUES).optional(),
  search: z.string().trim().max(80).optional(),
});

export const updateOrderStatusSchema = z
  .object({
    orderId: z.string().uuid('Invalid order ID'),
    toStatus: z.enum(['packed', 'shipped', 'delivered']),
    carrierName: z.string().trim().max(100).optional(),
    trackingNumber: z.string().trim().max(100).optional(),
    trackingUrl: z
      .string()
      .trim()
      .refine(
        (val) => !val || /^https?:\/\/.+/i.test(val),
        'Tracking URL must start with http:// or https://',
      )
      .optional(),
    note: z.string().trim().max(300).optional(),
  })
  .strict();

export const markCodCollectedSchema = z
  .object({
    orderId: z.string().uuid('Invalid order ID'),
    note: z.string().trim().max(300).optional(),
  })
  .strict();

export const cancelAdminOrderSchema = z
  .object({
    orderId: z.string().uuid('Invalid order ID'),
    reason: z
      .string()
      .trim()
      .min(3, 'Cancellation reason must be at least 3 characters')
      .max(300),
  })
  .strict();

export const adminCustomersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(80).optional(),
});

export const couponUpsertSchema = z
  .object({
    id: z.string().uuid().optional(),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z0-9_-]{3,32}$/,
        'Coupon code must be 3–32 uppercase letters, numbers, hyphens, or underscores',
      ),
    description: z.string().trim().max(240).optional(),
    discountType: z.enum(['percentage', 'flat_paise']),
    discountValue: z.coerce
      .number()
      .int('Discount value must be a whole integer (bps or paise)')
      .positive('Discount value must be greater than zero'),
    maxDiscountPaise: z.coerce.number().int().positive().nullable().optional(),
    minOrderPaise: z.coerce.number().int().min(0).default(0),
    usageLimit: z.coerce.number().int().positive().nullable().optional(),
    perUserLimit: z.coerce.number().int().min(1).max(100).default(1),
    startsAt: z.string().min(1, 'Start date is required'),
    endsAt: z.string().nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.discountType === 'percentage' && data.discountValue > 10000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountValue'],
        message: 'Percentage discount cannot exceed 100% (10,000 bps)',
      });
    }
    if (data.endsAt) {
      const startMs = Date.parse(data.startsAt);
      const endMs = Date.parse(data.endsAt);
      if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endsAt'],
          message: 'End date must be after start date',
        });
      }
    }
  });

export const toggleCouponSchema = z
  .object({
    couponId: z.string().uuid('Invalid coupon ID'),
    isActive: z.boolean(),
  })
  .strict();

export const storeSettingsUpdateSchema = z
  .object({
    storeName: z
      .string()
      .trim()
      .min(2, 'Store name must be at least 2 characters')
      .max(120),
    flatShippingPaise: z.coerce
      .number()
      .int()
      .min(0, 'Shipping fee cannot be negative')
      .max(1000000),
    freeShippingThresholdPaise: z.coerce
      .number()
      .int()
      .min(0, 'Threshold cannot be negative')
      .max(10000000),
    codEnabled: z.boolean(),
    codFeePaise: z.coerce
      .number()
      .int()
      .min(0, 'COD fee cannot be negative')
      .max(500000),
    codMaxOrderPaise: z.coerce
      .number()
      .int()
      .min(0, 'COD max order limit cannot be negative')
      .max(50000000),
    reservationTtlMinutes: z.coerce
      .number()
      .int()
      .min(5, 'Reservation window must be at least 5 minutes')
      .max(60, 'Reservation window cannot exceed 60 minutes'),
  })
  .strict();
