import { z } from 'zod';

export const slugSchema = z
  .string()
  .trim()
  .min(2, 'Slug must be at least 2 characters')
  .max(120, 'Slug is too long')
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug must contain only lowercase letters, numbers, and hyphens',
  );

export const categoryInputSchema = z.object({
  id: z.string().uuid().optional(),
  parentId: z.string().uuid().nullable().optional(),
  name: z
    .string()
    .trim()
    .min(2, 'Category name must be at least 2 characters')
    .max(120, 'Category name is too long'),
  slug: slugSchema,
  description: z.string().trim().max(500).optional().or(z.literal('')),
  imageUrl: z.string().trim().url('Enter a valid image URL').optional().or(z.literal('')),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});

export const toggleCategorySchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean(),
});

export type CategoryInput = z.infer<typeof categoryInputSchema>;
