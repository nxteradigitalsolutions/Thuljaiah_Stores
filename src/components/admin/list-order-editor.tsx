'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Plus,
  Trash2,
} from 'lucide-react';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatInrFromPaise, paiseToRupeesInput, rupeesToPaise } from '@/lib/money';
import { toMailtoHref, toTelHref } from '@/lib/utils';
import { adminSaveListRequestAction } from '@/modules/list-orders/actions';
import {
  LIST_PAYMENT_VALUES,
  LIST_STATUS_VALUES,
} from '@/modules/list-orders/schema';
import type {
  CatalogPickerVariant,
  ListPaymentMethod,
  ListRequestDetail,
  ListRequestStatus,
} from '@/modules/list-orders/types';

interface EditableListItem {
  key: string;
  variantId: string | null;
  itemName: string;
  quantityText: string;
  unitPriceRupees: string;
  lineTotalRupees: string;
  isAvailable: boolean;
}

export function ListOrderEditor({
  initialDetail,
  catalogVariants,
}: {
  initialDetail: ListRequestDetail;
  catalogVariants: CatalogPickerVariant[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [detail, setDetail] = useState(initialDetail);
  const [status, setStatus] = useState<ListRequestStatus>(initialDetail.status);
  const [paymentMethod, setPaymentMethod] = useState<ListPaymentMethod>(
    initialDetail.paymentMethod,
  );
  const [adminNotes, setAdminNotes] = useState(initialDetail.adminNotes ?? '');
  const [manualTotalRupees, setManualTotalRupees] = useState(
    paiseToRupeesInput(initialDetail.quotedTotalPaise),
  );
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [items, setItems] = useState<EditableListItem[]>(() =>
    initialDetail.items.map((item) => ({
      key: item.id,
      variantId: item.variantId,
      itemName: item.itemName,
      quantityText: item.quantityText,
      unitPriceRupees: paiseToRupeesInput(item.unitPricePaise),
      lineTotalRupees: paiseToRupeesInput(item.lineTotalPaise),
      isAvailable: item.isAvailable,
    })),
  );
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const computedItemsTotalPaise = items.reduce((sum, row) => {
    if (!row.isAvailable) return sum;
    return sum + rupeesToPaise(Number(row.lineTotalRupees) || 0);
  }, 0);

  const effectiveTotalPaise =
    items.length > 0
      ? computedItemsTotalPaise
      : rupeesToPaise(Number(manualTotalRupees) || 0);

  function addCustomItem() {
    setItems((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        variantId: null,
        itemName: '',
        quantityText: '1',
        unitPriceRupees: '0',
        lineTotalRupees: '0',
        isAvailable: true,
      },
    ]);
  }

  function addCatalogItem(variantId: string) {
    const match = catalogVariants.find((v) => v.variantId === variantId);
    if (!match) return;
    const priceStr = paiseToRupeesInput(match.pricePaise);
    setItems((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        variantId: match.variantId,
        itemName: match.label,
        quantityText: '1',
        unitPriceRupees: priceStr,
        lineTotalRupees: priceStr,
        isAvailable: match.availableQty > 0,
      },
    ]);
    setSelectedCatalogId('');
  }

  function updateItem(key: string, patch: Partial<EditableListItem>) {
    setItems((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch };
        if (
          patch.unitPriceRupees !== undefined &&
          patch.lineTotalRupees === undefined
        ) {
          next.lineTotalRupees = patch.unitPriceRupees;
        }
        return next;
      }),
    );
  }

  function removeItem(key: string) {
    setItems((prev) => prev.filter((row) => row.key !== key));
  }

  function handleSave() {
    setFeedback(null);

    const emptyNames = items.some((i) => !i.itemName.trim());
    if (emptyNames) {
      setFeedback({
        ok: false,
        message: 'Fill in or remove any blank item row before saving.',
      });
      return;
    }

    startTransition(async () => {
      const payload = {
        listRequestId: detail.id,
        status,
        paymentMethod,
        adminNotes,
        quotedTotalPaise: effectiveTotalPaise,
        items: items.map((row) => ({
          variantId: row.variantId,
          itemName: row.itemName.trim(),
          quantityText: row.quantityText.trim() || '1',
          unitPricePaise: rupeesToPaise(Number(row.unitPriceRupees) || 0),
          lineTotalPaise: rupeesToPaise(Number(row.lineTotalRupees) || 0),
          isAvailable: row.isAvailable,
        })),
      };

      const res = await adminSaveListRequestAction(payload);
      if (!res.success) {
        setFeedback({ ok: false, message: res.error.message });
        return;
      }

      setDetail(res.data);
      setStatus(res.data.status);
      setPaymentMethod(res.data.paymentMethod);
      setAdminNotes(res.data.adminNotes ?? '');
      setManualTotalRupees(paiseToRupeesInput(res.data.quotedTotalPaise));
      setFeedback({
        ok: true,
        message: 'Shopping list items, quote, and delivery status saved.',
      });
      router.refresh();
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Customer Uploaded Photo & Delivery Contact */}
      <div className="min-w-0 space-y-6 lg:col-span-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="font-serif text-lg">
                Captured List Photo
              </CardTitle>
              <CardDescription className="text-xs">
                Inspect customer&apos;s uploaded image while noting items.
              </CardDescription>
            </div>
            <StatusBadge status={detail.status} />
          </CardHeader>
          <CardContent className="space-y-3">
            {detail.imageSignedUrl ? (
              <>
                <div className="overflow-hidden rounded-xl border border-border bg-secondary/20 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={detail.imageSignedUrl}
                    alt={`Shopping list ${detail.requestNumber}`}
                    className="max-h-[460px] w-full rounded-lg object-contain"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="xs" asChild>
                    <a
                      href={detail.imageSignedUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink className="size-3.5" />
                      Open Full Size
                    </a>
                  </Button>
                  <Button variant="outline" size="xs" asChild>
                    <a
                      href={detail.imageSignedUrl}
                      download={`${detail.requestNumber}.jpg`}
                    >
                      <Download className="size-3.5" />
                      Download Photo
                    </a>
                  </Button>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-secondary/20 px-4 py-8 text-center text-xs text-muted-foreground">
                No photo attached — customer submitted typed notes below.
              </div>
            )}

            {detail.customerNotes && (
              <div className="rounded-lg border border-border/60 bg-secondary/30 p-3 text-xs">
                <p className="font-semibold text-foreground">Customer Notes</p>
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                  {detail.customerNotes}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="size-4 text-primary" />
              Customer &amp; Delivery Address
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <p className="text-sm font-semibold text-foreground">
              {detail.customerName}
            </p>
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <Phone className="size-3.5 text-primary" />
              <a
                href={toTelHref(detail.customerPhone)}
                className="hover:text-primary hover:underline"
              >
                {detail.customerPhone}
              </a>
            </p>
            {detail.customerEmail && (
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <Mail className="size-3.5 text-primary" />
                <a
                  href={toMailtoHref(detail.customerEmail)}
                  className="hover:text-primary hover:underline"
                >
                  {detail.customerEmail}
                </a>
              </p>
            )}
            <div className="border-t border-border pt-2 text-muted-foreground">
              <p>{detail.deliveryAddress.line1}</p>
              {detail.deliveryAddress.line2 && <p>{detail.deliveryAddress.line2}</p>}
              <p>
                {detail.deliveryAddress.city}, {detail.deliveryAddress.state} -{' '}
                {detail.deliveryAddress.postalCode}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Right: Admin Item Noting, Pricing & Fulfilment Status */}
      <div className="min-w-0 space-y-6 lg:col-span-7">
        {feedback && (
          <Alert
            variant={feedback.ok ? 'default' : 'destructive'}
            className={
              feedback.ok
                ? 'border-emerald-500/40 bg-emerald-500/5 text-emerald-800 dark:text-emerald-300'
                : undefined
            }
          >
            {feedback.ok ? (
              <CheckCircle2 className="size-4" />
            ) : (
              <AlertCircle className="size-4" />
            )}
            <AlertTitle>{feedback.ok ? 'Saved' : 'Error'}</AlertTitle>
            <AlertDescription className="text-xs">
              {feedback.message}
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-xl">
              Noted Items &amp; Price Quote
            </CardTitle>
            <CardDescription className="text-xs">
              Add items from the customer&apos;s photo using your catalog picker
              or enter custom items/weights manually.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex-1">
                <Select
                  value={selectedCatalogId}
                  onValueChange={(val) => addCatalogItem(val)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="+ Pick a catalog product to add..." />
                  </SelectTrigger>
                  <SelectContent>
                    {catalogVariants.map((variant) => (
                      <SelectItem
                        key={variant.variantId}
                        value={variant.variantId}
                      >
                        {variant.label} ({formatInrFromPaise(variant.pricePaise)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addCustomItem}
              >
                <Plus className="size-4" />
                Add Custom Item
              </Button>
            </div>

            {items.length > 0 ? (
              <div className="space-y-3">
                {items.map((row, index) => (
                  <div
                    key={row.key}
                    className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-secondary/20 p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="space-y-1 sm:col-span-5">
                      <Label className="text-[11px]">
                        Item #{index + 1} Name
                      </Label>
                      <Input
                        value={row.itemName}
                        onChange={(e) =>
                          updateItem(row.key, { itemName: e.target.value })
                        }
                        placeholder="e.g. Toor Dal / Bhimseni Camphor"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-[11px]">Qty / Unit</Label>
                      <Input
                        value={row.quantityText}
                        onChange={(e) =>
                          updateItem(row.key, { quantityText: e.target.value })
                        }
                        placeholder="1 kg"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-[11px]">Unit ₹</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.unitPriceRupees}
                        onChange={(e) =>
                          updateItem(row.key, {
                            unitPriceRupees: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-[11px]">Line ₹</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.lineTotalRupees}
                        onChange={(e) =>
                          updateItem(row.key, {
                            lineTotalRupees: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:col-span-1 sm:justify-end">
                      <label className="flex items-center gap-1.5 text-[11px] sm:hidden">
                        <Checkbox
                          checked={row.isAvailable}
                          onCheckedChange={(checked) =>
                            updateItem(row.key, {
                              isAvailable: checked === true,
                            })
                          }
                        />
                        In stock
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remove item"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => removeItem(row.key)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                    <div className="hidden items-center gap-2 sm:col-span-12 sm:flex">
                      <Checkbox
                        id={`avail-${row.key}`}
                        checked={row.isAvailable}
                        onCheckedChange={(checked) =>
                          updateItem(row.key, {
                            isAvailable: checked === true,
                          })
                        }
                      />
                      <Label
                        htmlFor={`avail-${row.key}`}
                        className="text-xs font-normal text-muted-foreground"
                      >
                        Item is available &amp; included in customer total
                      </Label>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
                No itemized rows added yet. Use the dropdown or{' '}
                <strong>Add Custom Item</strong> above, or enter a quick total
                estimate below.
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="list-status">Order Status</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as ListRequestStatus)}
                >
                  <SelectTrigger id="list-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LIST_STATUS_VALUES.map((st) => (
                      <SelectItem key={st} value={st}>
                        {st.replaceAll('_', ' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="list-payment">Payment Method</Label>
                <Select
                  value={paymentMethod}
                  onValueChange={(v) => setPaymentMethod(v as ListPaymentMethod)}
                >
                  <SelectTrigger id="list-payment">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LIST_PAYMENT_VALUES.map((pm) => (
                      <SelectItem key={pm} value={pm}>
                        {pm.toUpperCase()}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="list-total">
                  {items.length > 0 ? 'Calculated Total (₹)' : 'Quoted Total (₹)'}
                </Label>
                {items.length > 0 ? (
                  <div className="flex h-9 items-center rounded-md border border-border bg-secondary/40 px-3 font-serif text-base font-bold text-primary tabular-nums">
                    {formatInrFromPaise(computedItemsTotalPaise)}
                  </div>
                ) : (
                  <Input
                    id="list-total"
                    type="number"
                    step="0.01"
                    min="0"
                    value={manualTotalRupees}
                    onChange={(e) => setManualTotalRupees(e.target.value)}
                  />
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-list-notes">
                Store / Packing Notes (visible to customer)
              </Label>
              <Textarea
                id="admin-list-notes"
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                rows={3}
                placeholder="Note substitutions, packing updates, or expected delivery time..."
              />
            </div>

            <Button
              type="button"
              size="lg"
              disabled={isPending}
              onClick={handleSave}
              className="w-full rounded-full bg-primary font-semibold text-primary-foreground"
            >
              {isPending
                ? 'Saving List Details...'
                : `Save List & Update Status (${formatInrFromPaise(effectiveTotalPaise)})`}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
