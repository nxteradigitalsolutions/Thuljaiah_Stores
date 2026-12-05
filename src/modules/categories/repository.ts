import type { SupabaseClient } from '@supabase/supabase-js';
import type { CategoryRecord } from '@/modules/categories/types';

interface CategoryRow {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

function mapCategory(row: CategoryRow): CategoryRecord {
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    imageUrl: row.image_url,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function fetchCategories(
  supabase: SupabaseClient,
  includeInactive: boolean,
): Promise<CategoryRecord[]> {
  let query = supabase
    .from('categories')
    .select(
      'id, parent_id, name, slug, description, image_url, sort_order, is_active, created_at, updated_at',
    )
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (!includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to fetch categories');
  }

  return (data as CategoryRow[]).map(mapCategory);
}

export async function insertCategoryRow(
  supabase: SupabaseClient,
  input: {
    parentId?: string | null;
    name: string;
    slug: string;
    description?: string;
    imageUrl?: string;
    sortOrder: number;
    isActive: boolean;
  },
): Promise<CategoryRecord> {
  const { data, error } = await supabase
    .from('categories')
    .insert({
      parent_id: input.parentId ?? null,
      name: input.name,
      slug: input.slug,
      description: input.description || null,
      image_url: input.imageUrl || null,
      sort_order: input.sortOrder,
      is_active: input.isActive,
    })
    .select(
      'id, parent_id, name, slug, description, image_url, sort_order, is_active, created_at, updated_at',
    )
    .single();

  if (error || !data) {
    const err = new Error(error?.message ?? 'Failed to create category') as Error & {
      code?: string;
    };
    err.code = error?.code;
    throw err;
  }

  return mapCategory(data as CategoryRow);
}

export async function updateCategoryRow(
  supabase: SupabaseClient,
  id: string,
  input: {
    parentId?: string | null;
    name: string;
    slug: string;
    description?: string;
    imageUrl?: string;
    sortOrder: number;
    isActive: boolean;
  },
): Promise<CategoryRecord> {
  const { data, error } = await supabase
    .from('categories')
    .update({
      parent_id: input.parentId ?? null,
      name: input.name,
      slug: input.slug,
      description: input.description || null,
      image_url: input.imageUrl || null,
      sort_order: input.sortOrder,
      is_active: input.isActive,
    })
    .eq('id', id)
    .select(
      'id, parent_id, name, slug, description, image_url, sort_order, is_active, created_at, updated_at',
    )
    .single();

  if (error || !data) {
    const err = new Error(error?.message ?? 'Failed to update category') as Error & {
      code?: string;
    };
    err.code = error?.code;
    throw err;
  }

  return mapCategory(data as CategoryRow);
}

export async function updateCategoryStatusRow(
  supabase: SupabaseClient,
  id: string,
  isActive: boolean,
): Promise<CategoryRecord> {
  const { data, error } = await supabase
    .from('categories')
    .update({ is_active: isActive })
    .eq('id', id)
    .select(
      'id, parent_id, name, slug, description, image_url, sort_order, is_active, created_at, updated_at',
    )
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to update category status');
  }

  return mapCategory(data as CategoryRow);
}
