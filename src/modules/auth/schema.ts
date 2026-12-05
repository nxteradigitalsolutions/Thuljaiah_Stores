import { z } from 'zod';

const indianPhoneSchema = z
  .string()
  .trim()
  .regex(/^(\+91)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');

export const passwordPolicySchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const signUpSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(120, 'Full name is too long'),
    email: z.string().trim().email('Enter a valid email address').toLowerCase(),
    phone: indianPhoneSchema.optional().or(z.literal('')),
    password: passwordPolicySchema,
    confirmPassword: z.string(),
    next: z.string().optional(),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
  next: z.string().optional(),
});

export const resendVerificationSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
});

export const resetPasswordSchema = z
  .object({
    password: passwordPolicySchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name is too long'),
  phone: indianPhoneSchema.optional().or(z.literal('')),
});

export const addressSchema = z.object({
  id: z.string().uuid().optional(),
  label: z.string().trim().min(1, 'Label is required').max(50),
  recipientName: z
    .string()
    .trim()
    .min(2, 'Recipient name is required')
    .max(120),
  phone: indianPhoneSchema,
  line1: z.string().trim().min(3, 'Street address is required').max(250),
  line2: z.string().trim().max(250).optional().or(z.literal('')),
  landmark: z.string().trim().max(150).optional().or(z.literal('')),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().min(2, 'State is required').max(100),
  postalCode: z
    .string()
    .trim()
    .regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit Indian PIN code'),
  isDefault: z.boolean().default(false),
});

export function sanitizeNextPath(
  rawNext?: string | null,
  fallback = '/account',
): string {
  if (!rawNext) {
    return fallback;
  }
  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('://')
  ) {
    return fallback;
  }
  return trimmed;
}
