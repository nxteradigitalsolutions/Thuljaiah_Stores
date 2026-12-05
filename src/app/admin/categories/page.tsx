import type { Metadata } from 'next';
import { CategoriesManager } from '@/components/admin/categories-manager';
import { PageHeader } from '@/components/shared/page-header';
import { listAdminCategories } from '@/modules/categories/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Manage Categories',
  description:
    'Create and organize top-level departments and subcategories for Thuljaiah Stores.',
};

export default async function AdminCategoriesPage() {
  const categories = await listAdminCategories();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories"
        description="Manage top-level departments and subcategories for Puja, Kirana, and Ayurvedic items."
      />
      <CategoriesManager initialCategories={categories} />
    </div>
  );
}
