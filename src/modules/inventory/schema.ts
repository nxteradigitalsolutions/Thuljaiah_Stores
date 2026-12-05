import { z } from 'zod';

export const adjustInventorySchema = z.object({
  variantId: z.string().uuid('Invalid variant ID'),
  qtyDelta: z.coerce
    .number()
    .int('Quantity adjustment must be a whole number')
    .refine((val) => val !== 0, 'Quantity delta cannot be zero'),
  movementType: z.enum(['restock', 'adjustment', 'return'], {
    message: 'Movement type must be restock, adjustment, or return',
  }),
  reason: z
    .string()
    .trim()
    .min(3, 'Please provide a reason of at least 3 characters')
    .max(300, 'Reason is too long'),
});

export const updateLowStockThresholdSchema = z.object({
  variantId: z.string().uuid('Invalid variant ID'),
  lowStockThreshold: z.coerce
    .number()
    .int('Threshold must be a whole number')
    .min(0, 'Threshold cannot be negative')
    .max(10000, 'Threshold is too high'),
});
