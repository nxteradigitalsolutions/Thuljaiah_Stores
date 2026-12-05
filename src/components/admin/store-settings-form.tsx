'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, Save } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { FormField } from '@/components/shared/form-field';
import { updateAdminStoreSettingsAction } from '@/modules/admin/actions';
import type { AdminStoreSettings } from '@/modules/admin/types';

export function StoreSettingsForm({
  settings,
}: {
  settings: AdminStoreSettings;
}) {
  const router = useRouter();
  const [storeName, setStoreName] = useState(settings.storeName);
  const [flatShippingRupees, setFlatShippingRupees] = useState(
    String(settings.flatShippingPaise / 100),
  );
  const [freeShippingThresholdRupees, setFreeShippingThresholdRupees] =
    useState(String(settings.freeShippingThresholdPaise / 100));
  const [codEnabled, setCodEnabled] = useState(settings.codEnabled);
  const [codFeeRupees, setCodFeeRupees] = useState(
    String(settings.codFeePaise / 100),
  );
  const [codMaxOrderRupees, setCodMaxOrderRupees] = useState(
    String(settings.codMaxOrderPaise / 100),
  );
  const [reservationTtlMinutes, setReservationTtlMinutes] = useState(
    String(settings.reservationTtlMinutes),
  );

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);

    startTransition(async () => {
      const res = await updateAdminStoreSettingsAction({
        storeName,
        flatShippingPaise: Math.round(Number(flatShippingRupees) * 100),
        freeShippingThresholdPaise: Math.round(
          Number(freeShippingThresholdRupees) * 100,
        ),
        codEnabled,
        codFeePaise: Math.round(Number(codFeeRupees) * 100),
        codMaxOrderPaise: Math.round(Number(codMaxOrderRupees) * 100),
        reservationTtlMinutes: Number(reservationTtlMinutes),
      });

      if (!res.success) {
        setErrorMsg(res.error.message);
        return;
      }

      setNotice('Store settings saved and audit-logged.');
      router.refresh();
    });
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle className="font-serif text-xl">
          Checkout, Shipping & Payment Rules
        </CardTitle>
        <CardDescription>
          Changes apply immediately to cart calculations, shipping thresholds,
          Cash on Delivery limits, and Razorpay stock reservation holds.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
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

          <FormField label="Store Display Name" id="storeName" required>
            <Input
              id="storeName"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              required
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Flat Shipping Fee (INR)"
              id="flatShippingRupees"
              required
            >
              <Input
                id="flatShippingRupees"
                type="number"
                step="1"
                min="0"
                value={flatShippingRupees}
                onChange={(e) => setFlatShippingRupees(e.target.value)}
                required
              />
            </FormField>
            <FormField
              label="Free Shipping Subtotal Threshold (INR)"
              id="freeShippingThresholdRupees"
              required
            >
              <Input
                id="freeShippingThresholdRupees"
                type="number"
                step="1"
                min="0"
                value={freeShippingThresholdRupees}
                onChange={(e) =>
                  setFreeShippingThresholdRupees(e.target.value)
                }
                required
              />
            </FormField>
          </div>

          <div className="rounded-lg border border-border bg-secondary/20 p-4 space-y-4">
            <div className="flex items-center gap-2">
              <input
                id="codEnabled"
                type="checkbox"
                checked={codEnabled}
                onChange={(e) => setCodEnabled(e.target.checked)}
                className="size-4 rounded border-input accent-primary"
              />
              <Label htmlFor="codEnabled" className="font-medium">
                Enable Cash on Delivery (COD) at Checkout
              </Label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="COD Handling Fee (INR)" id="codFeeRupees">
                <Input
                  id="codFeeRupees"
                  type="number"
                  step="1"
                  min="0"
                  value={codFeeRupees}
                  onChange={(e) => setCodFeeRupees(e.target.value)}
                />
              </FormField>
              <FormField
                label="COD Max Order Total (INR)"
                id="codMaxOrderRupees"
              >
                <Input
                  id="codMaxOrderRupees"
                  type="number"
                  step="1"
                  min="0"
                  value={codMaxOrderRupees}
                  onChange={(e) => setCodMaxOrderRupees(e.target.value)}
                />
              </FormField>
            </div>
          </div>

          <FormField
            label="Online Payment Stock Hold TTL (Minutes, 5–60)"
            id="reservationTtlMinutes"
            required
          >
            <Input
              id="reservationTtlMinutes"
              type="number"
              min="5"
              max="60"
              value={reservationTtlMinutes}
              onChange={(e) => setReservationTtlMinutes(e.target.value)}
              required
            />
          </FormField>

          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Save Store Settings
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
