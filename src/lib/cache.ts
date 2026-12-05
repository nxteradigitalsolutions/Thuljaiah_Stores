import { revalidatePath, revalidateTag } from 'next/cache';

export const CACHE_TAGS = {
  categories: 'categories',
  products: 'products',
  productBySlug: (slug: string) => `product:${slug}`,
} as const;

export function revalidateCatalogTags(tags: string[], paths: string[] = []) {
  for (const tag of tags) {
    revalidateTag(tag, { expire: 0 });
  }
  for (const path of paths) {
    revalidatePath(path);
  }
}
