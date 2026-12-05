import type { SupabaseClient } from '@supabase/supabase-js';
import { unstable_cache } from 'next/cache';
import { STORE_CATEGORIES } from '@/data/storefront-catalog';
import { CACHE_TAGS, revalidateCatalogTags } from '@/lib/cache';
import { ConflictError, ValidationError } from '@/lib/errors';
import {
  createPublicClient,
  isSupabasePublicConfigured,
} from '@/lib/supabase/public';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/modules/auth/service';
import {
  fetchCategories,
  insertCategoryRow,
  updateCategoryRow,
  updateCategoryStatusRow,
} from '@/modules/categories/repository';
import {
  categoryInputSchema,
  toggleCategorySchema,
} from '@/modules/categories/schema';
import type { CategoryRecord, CategoryTreeNode } from '@/modules/categories/types';

function fallbackCategories(): CategoryRecord[] {
  const out: CategoryRecord[] = [];
  STORE_CATEGORIES.forEach((cat, idx) => {
    out.push({
      id: cat.id,
      parentId: null,
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      imageUrl: cat.imageUrl,
      sortOrder: idx + 1,
      isActive: true,
      createdAt: '2026-11-25T00:00:00Z',
      updatedAt: '2026-11-25T00:00:00Z',
    });
    cat.subcategories.forEach((sub, sIdx) => {
      out.push({
        id: `${cat.id}-${sub.slug}`,
        parentId: cat.id,
        name: sub.name,
        slug: sub.slug,
        description: null,
        imageUrl: null,
        sortOrder: sIdx + 1,
        isActive: true,
        createdAt: '2026-11-25T00:00:00Z',
        updatedAt: '2026-11-25T00:00:00Z',
      });
    });
  });
  return out;
}

const getCachedPublicCategories = unstable_cache(
  async (): Promise<CategoryRecord[]> => {
    if (!isSupabasePublicConfigured()) {
      return fallbackCategories();
    }
    const supabase = createPublicClient();
    return fetchCategories(supabase, false);
  },
  ['public-categories'],
  { tags: [CACHE_TAGS.categories], revalidate: 300 },
);

export async function listActiveCategories(): Promise<CategoryRecord[]> {
  return getCachedPublicCategories();
}

export async function listActiveCategoryTree(): Promise<CategoryTreeNode[]> {
  const all = await listActiveCategories();
  const roots = all.filter((c) => c.parentId === null);
  return roots.map((root) => ({
    ...root,
    children: all.filter((c) => c.parentId === root.id),
  }));
}

export async function getPublicCategoryBySlug(
  slug: string,
): Promise<CategoryRecord | null> {
  const all = await listActiveCategories();
  return all.find((c) => c.slug === slug) ?? null;
}

export async function listAdminCategories(
  client?: SupabaseClient,
): Promise<CategoryRecord[]> {
  const supabase = client ?? (await createClient());
  await requireAdmin(supabase);
  return fetchCategories(supabase, true);
}

export async function createCategory(
  rawInput: unknown,
  client?: SupabaseClient,
): Promise<CategoryRecord> {
  const supabase = client ?? (await createClient());
  await requireAdmin(supabase);

  const parsed = categoryInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid category input.',
    );
  }

  try {
    const created = await insertCategoryRow(supabase, parsed.data);
    revalidateCatalogTags(
      [CACHE_TAGS.categories, CACHE_TAGS.products],
      ['/', '/products', `/categories/${created.slug}`, '/admin/categories'],
    );
    return created;
  } catch (err) {
    if (err instanceof Error && 'code' in err && err.code === '23505') {
      throw new ConflictError(`Category slug "${parsed.data.slug}" already exists.`);
    }
    throw err;
  }
}

export async function updateCategory(
  id: string,
  rawInput: unknown,
  client?: SupabaseClient,
): Promise<CategoryRecord> {
  const supabase = client ?? (await createClient());
  await requireAdmin(supabase);

  const parsed = categoryInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid category input.',
    );
  }

  if (parsed.data.parentId && parsed.data.parentId === id) {
    throw new ValidationError('A category cannot be its own parent.');
  }

  try {
    const updated = await updateCategoryRow(supabase, id, parsed.data);
    revalidateCatalogTags(
      [CACHE_TAGS.categories, CACHE_TAGS.products],
      ['/', '/products', `/categories/${updated.slug}`, '/admin/categories'],
    );
    return updated;
  } catch (err) {
    if (err instanceof Error && 'code' in err && err.code === '23505') {
      throw new ConflictError(`Category slug "${parsed.data.slug}" already exists.`);
    }
    throw err;
  }
}

export async function toggleCategoryStatus(
  rawInput: unknown,
  client?: SupabaseClient,
): Promise<CategoryRecord> {
  const supabase = client ?? (await createClient());
  await requireAdmin(supabase);

  const parsed = toggleCategorySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError('Invalid category status update.');
  }

  const updated = await updateCategoryStatusRow(
    supabase,
    parsed.data.id,
    parsed.data.isActive,
  );
  revalidateCatalogTags(
    [CACHE_TAGS.categories, CACHE_TAGS.products],
    ['/', '/products', `/categories/${updated.slug}`, '/admin/categories'],
  );
  return updated;
}
