import { z } from 'zod';

export const verifyRazorpayPaymentSchema = z
  .object({
    orderId: z.string().uuid('Invalid order ID'),
    razorpayOrderId: z.string().trim().min(5, 'Invalid Razorpay order ID'),
    razorpayPaymentId: z.string().trim().min(5, 'Invalid Razorpay payment ID'),
    razorpaySignature: z.string().trim().min(16, 'Invalid Razorpay signature'),
  })
  .strict();

export const retryPaymentSchema = z
  .object({
    orderId: z.string().uuid('Invalid order ID'),
  })
  .strict();

export const recordPaymentFailureSchema = z
  .object({
    orderId: z.string().uuid('Invalid order ID'),
    razorpayOrderId: z.string().trim().min(5),
    razorpayPaymentId: z.string().trim().optional(),
    failureCode: z.string().trim().max(100).optional(),
    failureReason: z.string().trim().max(500).optional(),
  })
  .strict();

export const initiateRefundSchema = z
  .object({
    orderId: z.string().uuid('Invalid order ID'),
    amountPaise: z.coerce
      .number()
      .int('Refund amount must be in whole paise')
      .positive('Refund amount must be greater than zero'),
    reason: z
      .string()
      .trim()
      .min(3, 'Refund reason must be at least 3 characters')
      .max(300),
    restockItems: z.boolean().default(false),
  })
  .strict();
