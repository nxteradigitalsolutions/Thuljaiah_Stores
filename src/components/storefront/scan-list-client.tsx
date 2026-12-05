'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardList,
  MapPin,
  Upload,
  X,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import type { CustomerAddress } from '@/modules/auth/types';
import { validateClientImageFile } from '@/modules/catalogue/schema';

interface ScanListClientProps {
  isAuthenticated: boolean;
  defaultName: string;
  defaultPhone: string;
  defaultEmail: string;
  savedAddresses: CustomerAddress[];
}

export function ScanListClient({
  isAuthenticated,
  defaultName,
  defaultPhone,
  defaultEmail,
  savedAddresses,
}: ScanListClientProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const initialAddress =
    savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0] ?? null;

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState(
    initialAddress?.recipientName || defaultName,
  );
  const [customerPhone, setCustomerPhone] = useState(
    initialAddress?.phone || defaultPhone,
  );
  const [customerEmail, setCustomerEmail] = useState(defaultEmail);
  const [line1, setLine1] = useState(initialAddress?.line1 ?? '');
  const [line2, setLine2] = useState(initialAddress?.line2 ?? '');
  const [city, setCity] = useState(initialAddress?.city ?? '');
  const [state, setState] = useState(initialAddress?.state ?? '');
  const [postalCode, setPostalCode] = useState(initialAddress?.postalCode ?? '');
  const [customerNotes, setCustomerNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'upi' | 'pending'>(
    'cod',
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    id: string;
    requestNumber: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function handleSelectFile(file: File | null) {
    setErrorMessage(null);
    if (!file) return;
    const validationErr = validateClientImageFile(file);
    if (validationErr) {
      setErrorMessage(validationErr);
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function handleClearPhoto() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (uploadInputRef.current) uploadInputRef.current.value = '';
  }

  function applySavedAddress(address: CustomerAddress) {
    setCustomerName(address.recipientName);
    setCustomerPhone(address.phone);
    setLine1(address.line1);
    setLine2(address.line2 ?? '');
    setCity(address.city);
    setState(address.state);
    setPostalCode(address.postalCode);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedFile && customerNotes.trim().length < 3) {
      setErrorMessage(
        'Please capture or upload a photo of your shopping list, or type your items in the notes box.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      if (selectedFile) {
        formData.append('file', selectedFile);
      }
      formData.append('customerName', customerName);
      formData.append('customerPhone', customerPhone);
      formData.append('customerEmail', customerEmail);
      formData.append('line1', line1);
      formData.append('line2', line2);
      formData.append('city', city);
      formData.append('state', state);
      formData.append('postalCode', postalCode);
      formData.append('customerNotes', customerNotes);
      formData.append('paymentMethod', paymentMethod);

      const response = await fetch('/api/list-requests', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as {
        success?: boolean;
        data?: { id: string; requestNumber: string };
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.success || !payload.data) {
        setErrorMessage(
          payload?.error?.message ?? 'Could not submit your shopping list.',
        );
        return;
      }

      setSubmittedResult(payload.data);
      handleClearPhoto();
      setCustomerNotes('');
    } catch {
      setErrorMessage('Network error while uploading list. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submittedResult) {
    return (
      <Card className="mx-auto max-w-2xl border-emerald-500/40 bg-card shadow-lg">
        <CardContent className="space-y-5 p-8 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
            <CheckCircle2 className="size-8" />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              List Received Successfully
            </p>
            <h2 className="font-serif text-2xl font-bold text-foreground sm:text-3xl">
              Request #{submittedResult.requestNumber}
            </h2>
            <p className="mx-auto max-w-md text-sm text-muted-foreground">
              Thank you! Our store team has received your shopping list, will note
              down every item with current prices, and arrange prompt doorstep
              delivery.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {isAuthenticated && (
              <Button asChild className="rounded-full px-6">
                <Link href="/account/lists">
                  Track My Scanned Lists
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="rounded-full px-6"
              onClick={() => setSubmittedResult(null)}
            >
              Submit Another List
            </Button>
            <Button variant="ghost" asChild className="rounded-full px-6">
              <Link href="/products">Continue Shopping</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-12" noValidate>
      <div className="min-w-0 space-y-6 lg:col-span-6">
        {errorMessage && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle>Unable to submit list</AlertTitle>
            <AlertDescription className="text-xs">{errorMessage}</AlertDescription>
          </Alert>
        )}

        <Card className="border-border/70">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-serif text-xl">
              <Camera className="size-5 text-primary" />
              1. Capture or Upload List Photo
            </CardTitle>
            <CardDescription>
              Snap a clear photo of your handwritten grocery list, temple Puja
              samagri slip, or Ayurvedic prescription/note.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
            />
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Button
                type="button"
                size="lg"
                className="h-12 gap-2 rounded-xl bg-primary text-primary-foreground"
                onClick={() => cameraInputRef.current?.click()}
              >
                <Camera className="size-4" />
                Take Photo (Camera)
              </Button>
              <Button
                type="button"
                size="lg"
                variant="outline"
                className="h-12 gap-2 rounded-xl border-primary/35 text-primary hover:bg-indigo-tint"
                onClick={() => uploadInputRef.current?.click()}
              >
                <Upload className="size-4" />
                Upload from Gallery
              </Button>
            </div>

            {previewUrl ? (
              <div className="relative overflow-hidden rounded-xl border border-border bg-secondary/20 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Captured shopping list preview"
                  className="max-h-80 w-full rounded-lg object-contain"
                />
                <div className="mt-2 flex items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
                  <span className="truncate">
                    {selectedFile?.name} (
                    {selectedFile
                      ? `${Math.max(1, Math.round(selectedFile.size / 1024))} KB`
                      : ''}
                    )
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={handleClearPhoto}
                  >
                    <X className="size-3.5" />
                    Remove
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-secondary/25 px-4 py-8 text-center text-xs text-muted-foreground">
                <ClipboardList className="mx-auto mb-2 size-7 text-primary/70" />
                <p className="font-medium text-foreground">
                  No list photo selected yet
                </p>
                <p className="mt-1">
                  Supports JPEG, PNG, or WebP up to 5 MB (auto-compressed cleanly).
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="list-notes">
                Extra Items / Brand Preferences / Notes (Optional)
              </Label>
              <Textarea
                id="list-notes"
                value={customerNotes}
                onChange={(e) => setCustomerNotes(e.target.value)}
                rows={4}
                placeholder="Example: Pack 2kg Toor Dal separately, call before delivery, or type items directly here if you don't have a photo..."
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="min-w-0 space-y-6 lg:col-span-6">
        <Card className="border-border/70">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-serif text-xl">
              <MapPin className="size-5 text-primary" />
              2. Contact &amp; Delivery Details
            </CardTitle>
            <CardDescription>
              We will call/update you once items are noted &amp; packed for
              delivery.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {savedAddresses.length > 0 && (
              <div className="space-y-2 rounded-xl border border-border/60 bg-secondary/20 p-3">
                <p className="text-xs font-semibold text-muted-foreground">
                  Quick-fill from saved addresses:
                </p>
                <div className="flex flex-wrap gap-2">
                  {savedAddresses.map((addr) => (
                    <Button
                      key={addr.id}
                      type="button"
                      size="xs"
                      variant="outline"
                      className="rounded-full"
                      onClick={() => applySavedAddress(addr)}
                    >
                      {addr.label} · {addr.city}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="list-name">Full Name *</Label>
                <Input
                  id="list-name"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Recipient name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="list-phone">Mobile Number (10 digits) *</Label>
                <Input
                  id="list-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="9876543210"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="list-email">Email (Optional, for updates)</Label>
              <Input
                id="list-email"
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="list-line1">Address Line 1 *</Label>
              <Input
                id="list-line1"
                required
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                placeholder="House / Flat No., Building, Street"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="list-line2">Landmark / Area (Optional)</Label>
              <Input
                id="list-line2"
                value={line2}
                onChange={(e) => setLine2(e.target.value)}
                placeholder="Near temple, main road, etc."
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="list-city">City *</Label>
                <Input
                  id="list-city"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="list-state">State *</Label>
                <Input
                  id="list-state"
                  required
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="Telangana"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="list-pin">PIN Code *</Label>
                <Input
                  id="list-pin"
                  required
                  maxLength={6}
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="500001"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <Label>Preferred Payment Option</Label>
              <RadioGroup
                value={paymentMethod}
                onValueChange={(val) =>
                  setPaymentMethod(val as 'cod' | 'upi' | 'pending')
                }
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
              >
                <label
                  htmlFor="list-pay-cod"
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-card p-3 text-xs font-medium has-[button[data-state=checked]]:border-primary has-[button[data-state=checked]]:bg-primary/5"
                >
                  <RadioGroupItem value="cod" id="list-pay-cod" />
                  <span>Cash / UPI on Delivery (COD)</span>
                </label>
                <label
                  htmlFor="list-pay-upi"
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-card p-3 text-xs font-medium has-[button[data-state=checked]]:border-primary has-[button[data-state=checked]]:bg-primary/5"
                >
                  <RadioGroupItem value="upi" id="list-pay-upi" />
                  <span>Pay Online After Quote</span>
                </label>
              </RadioGroup>
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting}
              className="mt-2 h-12 w-full rounded-full bg-primary text-base font-semibold text-primary-foreground shadow-md hover:bg-primary-container"
            >
              {isSubmitting ? 'Uploading & Sending List...' : 'Send Shopping List to Store'}
            </Button>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
