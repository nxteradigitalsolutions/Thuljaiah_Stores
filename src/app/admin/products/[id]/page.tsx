import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ProductDetailEditor } from '@/components/admin/product-detail-editor';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { getAdminProductDetail } from '@/modules/catalogue/service';
import { listAdminCategories } from '@/modules/categories/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Edit Product',
  description:
    'Update product details, variants, SKU pricing, and uploaded images in Thuljaiah Stores.',
};

export default async function AdminProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [product, categories] = await Promise.all([
    getAdminProductDetail(id),
    listAdminCategories(),
  ]);

  if (!product) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={product.name}
        description={`Editing SKU variants, pricing, and images for /${product.slug}`}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/products">
              <ArrowLeft className="size-4" />
              All Products
            </Link>
          </Button>
        }
      />
      <ProductDetailEditor product={product} categories={categories} />
    </div>
  );
}
