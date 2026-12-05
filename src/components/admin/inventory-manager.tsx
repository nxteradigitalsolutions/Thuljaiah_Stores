'use client';

import { useState, useTransition } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/components/shared/form-field';
import {
  adjustInventoryAction,
  updateLowStockThresholdAction,
} from '@/modules/inventory/actions';
import type {
  AdminInventoryRow,
  AdminMovementType,
} from '@/modules/inventory/types';

export function InventoryManager({
  items,
}: {
  items: AdminInventoryRow[];
}) {
  const [selectedVariantId, setSelectedVariantId] = useState(
    items[0]?.variantId ?? '',
  );
  const [movementType, setMovementType] =
    useState<AdminMovementType>('restock');
  const [qtyDelta, setQtyDelta] = useState('10');
  const [reason, setReason] = useState('');
  const [thresholdValue, setThresholdValue] = useState('5');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleAdjust(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);

    startTransition(async () => {
      const result = await adjustInventoryAction({
        variantId: selectedVariantId,
        qtyDelta: Number(qtyDelta),
        movementType,
        reason,
      });

      if (!result.success) {
        setErrorMsg(result.error.message);
        return;
      }

      setNotice(
        `Updated stock to ${result.data.stockQty} (Available: ${result.data.availableQty}).`,
      );
      setReason('');
    });
  }

  function handleThresholdUpdate(variantId: string) {
    setNotice(null);
    setErrorMsg(null);
    startTransition(async () => {
      const result = await updateLowStockThresholdAction({
        variantId,
        lowStockThreshold: Number(thresholdValue),
      });
      if (!result.success) {
        setErrorMsg(result.error.message);
        return;
      }
      setNotice('Low-stock threshold updated.');
    });
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs">{errorMsg}</AlertDescription>
        </Alert>
      )}
      {notice && (
        <Alert>
          <CheckCircle2 className="size-4 text-emerald-700" />
          <AlertDescription className="text-xs">{notice}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">
            Adjust Variant Stock
          </CardTitle>
          <CardDescription>
            Every adjustment executes atomically via PostgreSQL `adjust_inventory`
            and writes an immutable `inventory_movements` ledger record.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdjust} className="grid gap-4 sm:grid-cols-4">
            <FormField id="inv-variant" label="SKU / Variant" required>
              <Select
                value={selectedVariantId}
                onValueChange={setSelectedVariantId}
              >
                <SelectTrigger id="inv-variant" className="w-full">
                  <SelectValue placeholder="Select SKU" />
                </SelectTrigger>
                <SelectContent>
                  {items.map((item) => (
                    <SelectItem key={item.variantId} value={item.variantId}>
                      {item.sku} — {item.productName} ({item.variantTitle})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField id="inv-type" label="Movement Type" required>
              <Select
                value={movementType}
                onValueChange={(v) => setMovementType(v as AdminMovementType)}
              >
                <SelectTrigger id="inv-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="restock">Restock (+)</SelectItem>
                  <SelectItem value="adjustment">Manual Adjustment (+/-)</SelectItem>
                  <SelectItem value="return">Customer Return (+)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField id="inv-delta" label="Quantity Delta" required>
              <Input
                id="inv-delta"
                type="number"
                value={qtyDelta}
                onChange={(e) => setQtyDelta(e.target.value)}
              />
            </FormField>

            <FormField id="inv-reason" label="Reason" required>
              <Input
                id="inv-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Supplier batch #204 received"
              />
            </FormField>

            <div className="sm:col-span-4 flex flex-wrap items-end gap-3">
              <Button type="submit" disabled={isPending || !selectedVariantId}>
                {isPending ? 'Updating...' : 'Apply Stock Adjustment'}
              </Button>
              <div className="ml-auto flex items-end gap-2">
                <FormField id="inv-thresh" label="Threshold">
                  <Input
                    id="inv-thresh"
                    type="number"
                    min="0"
                    className="w-24"
                    value={thresholdValue}
                    onChange={(e) => setThresholdValue(e.target.value)}
                  />
                </FormField>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending || !selectedVariantId}
                  onClick={() => handleThresholdUpdate(selectedVariantId)}
                >
                  Set Low-Stock Alert
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Current Stock</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Product / Variant</th>
                  <th className="px-4 py-3">Physical</th>
                  <th className="px-4 py-3">Reserved</th>
                  <th className="px-4 py-3">Available</th>
                  <th className="px-4 py-3">Threshold</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((row) => (
                  <tr key={row.inventoryId} className="hover:bg-secondary/20">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">
                      {row.sku}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {row.productName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {row.variantTitle}
                      </p>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{row.stockQty}</td>
                    <td className="px-4 py-3 tabular-nums">{row.reservedQty}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {row.availableQty}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {row.lowStockThreshold}
                    </td>
                    <td className="px-4 py-3">
                      {row.availableQty <= 0 ? (
                        <Badge variant="destructive">Out of Stock</Badge>
                      ) : row.isLowStock ? (
                        <Badge
                          variant="outline"
                          className="border-amber-300 bg-amber-50 text-amber-900"
                        >
                          Low Stock
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Healthy</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
