import { z } from 'zod';

export const addToCartSchema = z
  .object({
    variantId: z.string().uuid('Invalid variant ID'),
    quantity: z.coerce
      .number()
      .int('Quantity must be a whole number')
      .min(1, 'Quantity must be at least 1')
      .max(99, 'Maximum quantity per item is 99'),
  })
  .strict();

export const updateCartItemSchema = z
  .object({
    variantId: z.string().uuid('Invalid variant ID'),
    quantity: z.coerce
      .number()
      .int('Quantity must be a whole number')
      .min(0, 'Quantity cannot be negative')
      .max(99, 'Maximum quantity per item is 99'),
  })
  .strict();

export const removeCartItemSchema = z
  .object({
    variantId: z.string().uuid('Invalid variant ID'),
  })
  .strict();

export const applyCouponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, 'Coupon code must be at least 3 characters')
      .max(32, 'Coupon code is too long')
      .transform((c) => c.toUpperCase()),
  })
  .strict();
