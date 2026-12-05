import { z } from 'zod';

/**
 * Strict schema rejecting any browser-submitted prices, discounts, shipping,
 * or payment statuses. Only IDs, payment method choice, notes, and idempotency key are accepted.
 */
export const placeOrderSchema = z
  .object({
    addressId: z.string().uuid('Select a valid delivery address'),
    paymentMethod: z.enum(['razorpay', 'cod'], {
      message: 'Payment method must be Razorpay or Cash on Delivery',
    }),
    couponCode: z
      .string()
      .trim()
      .max(32)
      .transform((v) => v.toUpperCase())
      .optional()
      .or(z.literal('')),
    customerNotes: z.string().trim().max(500).optional().or(z.literal('')),
    idempotencyKey: z
      .string()
      .trim()
      .min(8, 'Missing checkout idempotency key')
      .max(128),
  })
  .strict();

export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
