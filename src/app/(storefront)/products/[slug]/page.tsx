import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/shared/breadcrumbs';
import { ProductGrid } from '@/components/storefront/product-grid';
import { ProductImageGallery } from '@/components/storefront/product-image-gallery';
import { ProductPurchasePanel } from '@/components/storefront/product-purchase-panel';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  getPublicProductBySlug,
  searchPublicProducts,
} from '@/modules/catalogue/service';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getPublicProductBySlug(slug);
  if (!product) {
    return { title: 'Product Not Found' };
  }
  return {
    title: product.name,
    description: product.shortDescription,
  };
}

function getDepartmentGuidanceHeading(categorySlug: string): {
  title: string;
  emptyNotice: string;
} {
  if (categorySlug === 'ayurvedic-general-items') {
    return {
      title: 'Ayurvedic Formulation & Usage Specifications',
      emptyNotice:
        'Ingredients, usage guidance, safety warnings, and manufacturer details appear here when supplied on the product record.',
    };
  }
  if (categorySlug === 'kirana-items') {
    return {
      title: 'Grocery Weight & Packaging Specifications',
      emptyNotice:
        'Net weight, packaging format, and storage specifications appear here from verified product attributes.',
    };
  }
  return {
    title: 'Puja Material & Craft Specifications',
    emptyNotice:
      'Material, dimensions, and ritual usage specifications appear here from verified product attributes.',
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getPublicProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const relatedResult = await searchPublicProducts({
    categorySlug: product.categorySlug,
    page: 1,
    pageSize: 4,
  });
  const relatedProducts = relatedResult.items
    .filter((p) => p.id !== product.id)
    .slice(0, 3);

  const deptGuidance = getDepartmentGuidanceHeading(product.categorySlug);
  const weightSet = product.variants
    .filter((v) => v.weightGrams > 0)
    .map((v) => `${v.title} (${v.weightGrams}g)`);

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            {
              label: product.categoryName,
              href: `/categories/${product.categorySlug}`,
            },
            { label: product.name },
          ]}
        />

        <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <ProductImageGallery
              images={product.images}
              productName={product.name}
            />
          </div>

          <div className="space-y-6 lg:col-span-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{product.categoryName}</Badge>
                <span className="text-xs font-medium text-muted-foreground">
                  {product.brand}
                </span>
              </div>
              <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {product.name}
              </h1>
              <p className="text-base text-muted-foreground">
                {product.shortDescription}
              </p>
            </div>

            <ProductPurchasePanel product={product} />

            <Separator />

            <div className="space-y-4">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Product Description
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {product.description}
              </p>

              <div className="space-y-2 pt-1">
                <h3 className="text-sm font-semibold text-foreground">
                  {deptGuidance.title}
                </h3>

                {product.attributes.length === 0 &&
                !product.hsnCode &&
                weightSet.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border bg-card p-4 text-xs text-muted-foreground">
                    {deptGuidance.emptyNotice}
                  </p>
                ) : (
                  <dl className="grid gap-3 rounded-xl border border-border bg-card p-4 text-sm sm:grid-cols-2">
                    {product.attributes.map((attr) => (
                      <div key={attr.label}>
                        <dt className="text-xs font-medium text-muted-foreground">
                          {attr.label}
                        </dt>
                        <dd className="mt-0.5 font-medium text-foreground">
                          {attr.value}
                        </dd>
                      </div>
                    ))}
                    {weightSet.length > 0 && (
                      <div>
                        <dt className="text-xs font-medium text-muted-foreground">
                          Available Pack Weights
                        </dt>
                        <dd className="mt-0.5 font-medium text-foreground">
                          {weightSet.join(', ')}
                        </dd>
                      </div>
                    )}
                    {product.hsnCode && (
                      <div>
                        <dt className="text-xs font-medium text-muted-foreground">
                          HSN Code
                        </dt>
                        <dd className="mt-0.5 font-mono text-xs text-foreground">
                          {product.hsnCode}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {relatedProducts.length > 0 && (
        <section className="space-y-5 border-t border-border pt-10">
          <h2 className="font-serif text-2xl font-semibold text-foreground">
            More from {product.categoryName}
          </h2>
          <ProductGrid products={relatedProducts} columns={3} />
        </section>
      )}
    </div>
  );
}
