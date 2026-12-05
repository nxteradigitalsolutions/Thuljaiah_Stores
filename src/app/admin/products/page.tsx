import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Pencil, Plus, Search } from 'lucide-react';
import { ProductStatusToggle } from '@/components/admin/product-status-toggle';
import { PageHeader } from '@/components/shared/page-header';
import { PaginationControls } from '@/components/shared/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatInrFromPaise } from '@/lib/money';
import { listAdminProducts } from '@/modules/catalogue/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Manage Products',
  description:
    'Browse, search, toggle visibility, and edit catalogue items in Thuljaiah Stores.',
};

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const q = params.q ?? '';
  const status =
    params.status === 'active' || params.status === 'inactive'
      ? params.status
      : 'all';
  const page = params.page ? Math.max(1, Number(params.page) || 1) : 1;

  const result = await listAdminProducts({
    page,
    pageSize: 15,
    q,
    status,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products"
        description="Manage storefront catalogue, variants, pricing, and active status."
        actions={
          <Button asChild>
            <Link href="/admin/products/new">
              <Plus className="size-4" />
              New Product
            </Link>
          </Button>
        }
      />

      <form
        method="GET"
        className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4"
      >
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={q}
            placeholder="Search by product name, slug, or brand..."
            className="pl-9"
          />
        </div>
        <select
          name="status"
          defaultValue={status}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          aria-label="Filter by product status"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      <Card>
        <CardContent className="p-0">
          {result.items.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No products found matching your query.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">From Price</th>
                    <th className="px-4 py-3">Variants</th>
                    <th className="px-4 py-3">Available Stock</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {result.items.map((item) => (
                    <tr key={item.id} className="hover:bg-secondary/20">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {item.primaryImageUrl && (
                            <div className="relative size-10 shrink-0 overflow-hidden rounded-md bg-secondary/40">
                              <Image
                                src={item.primaryImageUrl}
                                alt={item.name}
                                fill
                                sizes="40px"
                                className="object-cover"
                              />
                            </div>
                          )}
                          <div>
                            <p className="font-medium text-foreground">
                              {item.name}
                            </p>
                            <p className="font-mono text-xs text-muted-foreground">
                              /{item.slug}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {item.categoryName}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {item.minPricePaise !== null
                          ? formatInrFromPaise(item.minPricePaise)
                          : '—'}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {item.variantCount}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {item.totalAvailableQty}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={item.isActive ? 'secondary' : 'outline'}>
                          {item.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button variant="outline" size="xs" asChild>
                            <Link href={`/admin/products/${item.id}`}>
                              <Pencil className="size-3.5" />
                              Edit
                            </Link>
                          </Button>
                          <ProductStatusToggle
                            productId={item.id}
                            isActive={item.isActive}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <PaginationControls
        basePath="/admin/products"
        currentPage={result.currentPage}
        totalPages={result.totalPages}
        searchParams={params}
      />
    </div>
  );
}
