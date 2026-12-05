import type { Metadata } from 'next';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { InventoryManager } from '@/components/admin/inventory-manager';
import { PageHeader } from '@/components/shared/page-header';
import { PaginationControls } from '@/components/shared/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  listAdminInventory,
  listInventoryMovements,
} from '@/modules/inventory/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Inventory & Stock Movements',
  description:
    'Track SKU stock balances, reserved units, restock adjustments, and historical inventory movements.',
};

export default async function AdminInventoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const tab = params.tab === 'movements' ? 'movements' : 'stock';
  const q = params.q ?? '';
  const lowStockOnly = params.lowStock === '1';
  const page = params.page ? Math.max(1, Number(params.page) || 1) : 1;

  if (tab === 'movements') {
    const movements = await listInventoryMovements({ page, pageSize: 20 });

    return (
      <div className="space-y-6">
        <PageHeader
          title="Inventory Movements"
          description="Immutable stock ledger across restocks, reservations, deductions, and adjustments."
          actions={
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/inventory">Back to Stock Levels</Link>
            </Button>
          }
        />

        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-xl">
              Movement Ledger ({movements.totalCount})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Delta</th>
                    <th className="px-4 py-3">Stock After</th>
                    <th className="px-4 py-3">Reserved After</th>
                    <th className="px-4 py-3">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {movements.items.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(m.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold">
                          {m.sku}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {m.productName} ({m.variantTitle})
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="capitalize">
                          {m.movementType}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                      </td>
                      <td className="px-4 py-3 tabular-nums">{m.stockAfter}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {m.reservedAfter}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {m.reason ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <PaginationControls
          basePath="/admin/inventory"
          currentPage={movements.currentPage}
          totalPages={movements.totalPages}
          searchParams={params}
        />
      </div>
    );
  }

  const inventory = await listAdminInventory({
    page,
    pageSize: 15,
    q,
    lowStockOnly,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Management"
        description="Monitor live available stock, update thresholds, and record audited stock adjustments."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/inventory?tab=movements">
              View Stock Movements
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
            placeholder="Search by SKU or product name..."
            className="pl-9"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="lowStock"
            value="1"
            defaultChecked={lowStockOnly}
          />
          <span>Low stock only</span>
        </label>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      <InventoryManager items={inventory.items} />

      <PaginationControls
        basePath="/admin/inventory"
        currentPage={inventory.currentPage}
        totalPages={inventory.totalPages}
        searchParams={params}
      />
    </div>
  );
}
