import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ProductCreateForm } from '@/components/admin/product-create-form';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { listAdminCategories } from '@/modules/categories/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Create Product',
  description:
    'Add a new Puja, Kirana, or Ayurvedic product with pricing, SKU, and opening stock.',
};

export default async function AdminNewProductPage() {
  const categories = await listAdminCategories();

  return (
    <div className="space-y-6">
      <PageHeader
        title="New Product"
        description="Add a new product with its primary SKU, pricing, and opening stock."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/products">
              <ArrowLeft className="size-4" />
              Back to Products
            </Link>
          </Button>
        }
      />
      <ProductCreateForm categories={categories} />
    </div>
  );
}
