'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, Plus, Power, Search } from 'lucide-react';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/components/shared/form-field';
import { formatInrFromPaise } from '@/lib/money';
import {
  toggleAdminCouponAction,
  upsertAdminCouponAction,
} from '@/modules/admin/actions';
import type { AdminCoupon } from '@/modules/admin/types';

function toLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function CouponsManager({ coupons }: { coupons: AdminCoupon[] }) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'flat_paise'>(
    'percentage',
  );
  // Display human-friendly percent (e.g. 10) or rupees (e.g. 50) in the form, convert to bps/paise on submit
  const [discountDisplayValue, setDiscountDisplayValue] = useState('10');
  const [maxDiscountRupees, setMaxDiscountRupees] = useState('150');
  const [minOrderRupees, setMinOrderRupees] = useState('499');
  const [usageLimit, setUsageLimit] = useState('');
  const [perUserLimit, setPerUserLimit] = useState('1');
  const [startsAt, setStartsAt] = useState(() =>
    toLocalDateTimeInput(new Date().toISOString()),
  );
  const [endsAt, setEndsAt] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function loadForEdit(coupon: AdminCoupon) {
    setEditingId(coupon.id);
    setCode(coupon.code);
    setDescription(coupon.description ?? '');
    setDiscountType(coupon.discountType);
    setDiscountDisplayValue(
      coupon.discountType === 'percentage'
        ? String(coupon.discountValue / 100)
        : String(coupon.discountValue / 100),
    );
    setMaxDiscountRupees(
      coupon.maxDiscountPaise ? String(coupon.maxDiscountPaise / 100) : '',
    );
    setMinOrderRupees(String(coupon.minOrderPaise / 100));
    setUsageLimit(coupon.usageLimit ? String(coupon.usageLimit) : '');
    setPerUserLimit(String(coupon.perUserLimit));
    setStartsAt(toLocalDateTimeInput(coupon.startsAt));
    setEndsAt(toLocalDateTimeInput(coupon.endsAt));
    setIsActive(coupon.isActive);
    setNotice(null);
    setErrorMsg(null);
  }

  function resetForm() {
    setEditingId(undefined);
    setCode('');
    setDescription('');
    setDiscountType('percentage');
    setDiscountDisplayValue('10');
    setMaxDiscountRupees('150');
    setMinOrderRupees('499');
    setUsageLimit('');
    setPerUserLimit('1');
    setStartsAt(toLocalDateTimeInput(new Date().toISOString()));
    setEndsAt('');
    setIsActive(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);

    const rawNum = Number(discountDisplayValue);
    if (!Number.isFinite(rawNum) || rawNum <= 0) {
      setErrorMsg('Discount value must be greater than zero.');
      return;
    }

    const discountValue = Math.round(rawNum * 100); // percent*100 => bps, rupees*100 => paise
    const maxDiscountPaise =
      discountType === 'percentage' && maxDiscountRupees.trim()
        ? Math.round(Number(maxDiscountRupees) * 100)
        : null;
    if (maxDiscountPaise !== null && (!Number.isFinite(maxDiscountPaise) || maxDiscountPaise <= 0)) {
      setErrorMsg('Max discount cap must be greater than zero.');
      return;
    }

    const minOrderPaise = minOrderRupees.trim()
      ? Math.round(Number(minOrderRupees) * 100)
      : 0;
    if (!Number.isFinite(minOrderPaise) || minOrderPaise < 0) {
      setErrorMsg('Minimum order amount cannot be negative.');
      return;
    }

    const parsedStarts = startsAt ? new Date(startsAt) : new Date();
    if (Number.isNaN(parsedStarts.getTime())) {
      setErrorMsg('Enter a valid start date and time.');
      return;
    }

    let endsAtIso: string | null = null;
    if (endsAt.trim()) {
      const parsedEnds = new Date(endsAt.trim());
      if (Number.isNaN(parsedEnds.getTime())) {
        setErrorMsg('Enter a valid end date and time.');
        return;
      }
      endsAtIso = parsedEnds.toISOString();
    }

    startTransition(async () => {
      const res = await upsertAdminCouponAction({
        id: editingId,
        code: code.trim().toUpperCase(),
        description: description.trim() || undefined,
        discountType,
        discountValue,
        maxDiscountPaise,
        minOrderPaise,
        usageLimit: usageLimit.trim() ? Number(usageLimit) : null,
        perUserLimit: Number(perUserLimit) || 1,
        startsAt: parsedStarts.toISOString(),
        endsAt: endsAtIso,
        isActive,
      });

      if (!res.success) {
        setErrorMsg(res.error.message);
        return;
      }

      setNotice(res.message ?? `Coupon ${res.data.code} saved.`);
      resetForm();
      router.refresh();
    });
  }

  function handleToggle(coupon: AdminCoupon) {
    setNotice(null);
    setErrorMsg(null);
    startTransition(async () => {
      const res = await toggleAdminCouponAction({
        couponId: coupon.id,
        isActive: !coupon.isActive,
      });
      if (!res.success) {
        setErrorMsg(res.error.message);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="font-serif text-xl">
            {editingId ? `Edit Coupon (${code})` : 'Create Promotional Coupon'}
          </CardTitle>
          <CardDescription>
            Discounts are always evaluated on the server during cart & checkout.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3">
            {notice && (
              <Alert>
                <CheckCircle2 className="size-4 text-emerald-700" />
                <AlertDescription className="text-xs">{notice}</AlertDescription>
              </Alert>
            )}
            {errorMsg && (
              <Alert variant="destructive">
                <AlertCircle className="size-4" />
                <AlertDescription className="text-xs">{errorMsg}</AlertDescription>
              </Alert>
            )}

            <FormField label="Coupon Code" id="couponCode" required>
              <Input
                id="couponCode"
                placeholder="FESTIVE10"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                required
              />
            </FormField>

            <FormField label="Description" id="couponDesc">
              <Input
                id="couponDesc"
                placeholder="10% off on orders above ₹499"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </FormField>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Discount Type" id="discountType">
                <Select
                  value={discountType}
                  onValueChange={(v) =>
                    setDiscountType(v as 'percentage' | 'flat_paise')
                  }
                >
                  <SelectTrigger id="discountType">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">Percentage (%)</SelectItem>
                    <SelectItem value="flat_paise">Flat Amount (₹)</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField
                label={
                  discountType === 'percentage'
                    ? 'Percentage (%)'
                    : 'Flat Discount (INR)'
                }
                id="discountVal"
                required
              >
                <Input
                  id="discountVal"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={discountType === 'percentage' ? '100' : undefined}
                  value={discountDisplayValue}
                  onChange={(e) => setDiscountDisplayValue(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {discountType === 'percentage' && (
                <FormField label="Max Discount Cap (INR)" id="maxCap">
                  <Input
                    id="maxCap"
                    type="number"
                    step="1"
                    min="1"
                    placeholder="No cap"
                    value={maxDiscountRupees}
                    onChange={(e) => setMaxDiscountRupees(e.target.value)}
                  />
                </FormField>
              )}

              <FormField label="Minimum Order (INR)" id="minOrder">
                <Input
                  id="minOrder"
                  type="number"
                  step="1"
                  min="0"
                  value={minOrderRupees}
                  onChange={(e) => setMinOrderRupees(e.target.value)}
                />
              </FormField>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Total Usage Limit" id="usageLimit">
                <Input
                  id="usageLimit"
                  type="number"
                  min="1"
                  placeholder="Unlimited"
                  value={usageLimit}
                  onChange={(e) => setUsageLimit(e.target.value)}
                />
              </FormField>
              <FormField label="Per-Customer Limit" id="perUserLimit" required>
                <Input
                  id="perUserLimit"
                  type="number"
                  min="1"
                  max="100"
                  value={perUserLimit}
                  onChange={(e) => setPerUserLimit(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Starts At" id="startsAt" required>
                <Input
                  id="startsAt"
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Ends At (optional)" id="endsAt">
                <Input
                  id="endsAt"
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                />
              </FormField>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                id="couponActive"
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="size-4 rounded border-input accent-primary"
              />
              <Label htmlFor="couponActive" className="text-xs font-normal">
                Coupon active immediately
              </Label>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Plus className="size-4" />
                )}
                {editingId ? 'Save Changes' : 'Create Coupon'}
              </Button>
              {editingId && (
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancel Edit
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="font-serif text-xl">
              Active &amp; Past Coupons ({coupons.length})
            </CardTitle>
            <div className="flex items-center gap-2">
              <div className="relative w-44">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter code..."
                  aria-label="Filter coupon codes"
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'active' | 'disabled')
                }
                aria-label="Filter coupon status"
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Benefit</th>
                  <th className="px-4 py-3">Min Order</th>
                  <th className="px-4 py-3">Usage</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(() => {
                  const needle = searchTerm.trim().toLowerCase();
                  const visibleCoupons = coupons.filter((c) => {
                    if (statusFilter === 'active' && !c.isActive) return false;
                    if (statusFilter === 'disabled' && c.isActive) return false;
                    if (
                      needle &&
                      !c.code.toLowerCase().includes(needle) &&
                      !(c.description ?? '').toLowerCase().includes(needle)
                    ) {
                      return false;
                    }
                    return true;
                  });
                  if (visibleCoupons.length === 0) {
                    return (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-sm text-muted-foreground"
                        >
                          No coupons match your filter criteria.
                        </td>
                      </tr>
                    );
                  }
                  return visibleCoupons.map((c) => (
                    <tr key={c.id} className="hover:bg-secondary/20">
                      <td className="px-4 py-3">
                        <p className="font-mono font-semibold text-foreground">
                          {c.code}
                        </p>
                        {c.description && (
                          <p className="text-xs text-muted-foreground">
                            {c.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {c.discountType === 'percentage'
                          ? `${(c.discountValue / 100).toFixed(c.discountValue % 100 === 0 ? 0 : 2)}%`
                          : formatInrFromPaise(c.discountValue)}
                        {c.maxDiscountPaise && (
                          <span className="block text-xs text-muted-foreground">
                            Max {formatInrFromPaise(c.maxDiscountPaise)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {formatInrFromPaise(c.minOrderPaise)}
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        {c.usageCount}
                        {c.usageLimit ? ` / ${c.usageLimit}` : ' / ∞'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={c.isActive ? 'default' : 'secondary'}>
                          {c.isActive ? 'Active' : 'Disabled'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => loadForEdit(c)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={isPending}
                            onClick={() => handleToggle(c)}
                            aria-label={
                              c.isActive ? `Disable ${c.code}` : `Enable ${c.code}`
                            }
                          >
                            <Power className="size-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
