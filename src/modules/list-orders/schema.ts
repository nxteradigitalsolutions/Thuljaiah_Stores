import { z } from 'zod';

export const LIST_STATUS_VALUES = [
  'submitted',
  'reviewing',
  'quoted',
  'confirmed',
  'packed',
  'dispatched',
  'delivered',
  'cancelled',
] as const;

export const LIST_PAYMENT_VALUES = ['cod', 'upi', 'online', 'pending'] as const;

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}

export const createListRequestMetaSchema = z
  .object({
    customerName: z
      .string()
      .trim()
      .min(2, 'Enter your full name.')
      .max(120, 'Name is too long.'),
    customerPhone: z
      .string()
      .trim()
      .transform(normalizeIndianPhone)
      .refine((v) => /^[6-9]\d{9}$/.test(v), {
        message: 'Enter a valid 10-digit Indian mobile number.',
      }),
    customerEmail: z
      .string()
      .trim()
      .email('Enter a valid email address.')
      .optional()
      .or(z.literal('')),
    line1: z
      .string()
      .trim()
      .min(4, 'Enter your house number, street, or area.')
      .max(250),
    line2: z.string().trim().max(200).optional().or(z.literal('')),
    city: z.string().trim().min(2, 'Enter your city.').max(100),
    state: z.string().trim().min(2, 'Enter your state.').max(100),
    postalCode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Enter a valid 6-digit Indian PIN code.'),
    customerNotes: z.string().trim().max(2000).optional().or(z.literal('')),
    paymentMethod: z.enum(LIST_PAYMENT_VALUES).default('cod'),
    hasImage: z.boolean().default(false),
  })
  .refine(
    (data) => data.hasImage || Boolean(data.customerNotes && data.customerNotes.trim().length >= 3),
    {
      message: 'Please capture/upload a photo of your list or type your items.',
      path: ['customerNotes'],
    },
  );

export const listRequestItemInputSchema = z.object({
  variantId: z.string().uuid().nullable().optional(),
  itemName: z
    .string()
    .trim()
    .min(1, 'Item name cannot be empty.')
    .max(200),
  quantityText: z.string().trim().min(1).max(60).default('1'),
  unitPricePaise: z.number().int().min(0).max(100_000_000),
  lineTotalPaise: z.number().int().min(0).max(100_000_000),
  isAvailable: z.boolean().default(true),
});

export const adminUpdateListRequestSchema = z.object({
  listRequestId: z.string().uuid('Invalid list request ID.'),
  status: z.enum(LIST_STATUS_VALUES),
  paymentMethod: z.enum(LIST_PAYMENT_VALUES),
  adminNotes: z.string().trim().max(2000).optional().or(z.literal('')),
  quotedTotalPaise: z.number().int().min(0).max(100_000_000),
  items: z.array(listRequestItemInputSchema).max(150),
});
