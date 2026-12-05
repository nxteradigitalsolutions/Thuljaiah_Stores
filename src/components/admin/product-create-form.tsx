'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ImagePlus } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { FormField } from '@/components/shared/form-field';
import { createProductAction } from '@/modules/catalogue/actions';
import { validateClientImageFile } from '@/modules/catalogue/schema';
import type { CategoryRecord } from '@/modules/categories/types';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function ProductCreateForm({
  categories,
}: {
  categories: CategoryRecord[];
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [brand, setBrand] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [gstRatePercent, setGstRatePercent] = useState('0');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const [initialSku, setInitialSku] = useState('');
  const [initialVariantTitle, setInitialVariantTitle] = useState('Default');
  const [mrpInr, setMrpInr] = useState('');
  const [priceInr, setPriceInr] = useState('');
  const [weightGrams, setWeightGrams] = useState('');
  const [initialStockQty, setInitialStockQty] = useState('0');

  const imageInputRef = useRef<HTMLInputElement>(null);
  const [initialImage, setInitialImage] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageAltText, setImageAltText] = useState('');
  const [createdProductId, setCreatedProductId] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleInitialImageChange(file: File | null) {
    setErrorMsg(null);
    setInitialImage(file);
    if (!file) {
      setImagePreviewUrl(null);
      return;
    }
    const fileError = validateClientImageFile(file);
    if (fileError) {
      setErrorMsg(fileError);
      setImagePreviewUrl(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImagePreviewUrl(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.readAsDataURL(file);
  }

  async function uploadInitialProductImage(productId: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('altText', imageAltText || name);
    formData.append('isPrimary', 'true');

    const res = await fetch(`/api/admin/products/${productId}/images`, {
      method: 'POST',
      body: formData,
    });
    const payload = (await res.json().catch(() => null)) as
      | { success: true }
      | { success: false; error?: { message?: string } }
      | null;
    if (!res.ok || !payload || !payload.success) {
      throw new Error(
        (payload && !payload.success && payload.error?.message) ||
          'Product was created, but image upload failed.',
      );
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (initialImage) {
      const fileErr = validateClientImageFile(initialImage);
      if (fileErr) {
        setErrorMsg(fileErr);
        return;
      }
    }

    const mrpPaise = Math.round(Number(mrpInr) * 100);
    const pricePaise = Math.round(Number(priceInr) * 100);
    const gstRateBps = Math.round(Number(gstRatePercent) * 100);

    startTransition(async () => {
      try {
        let productId = createdProductId;
        if (!productId) {
          const result = await createProductAction({
            categoryId,
            name,
            slug,
            shortDescription,
            description,
            brand,
            hsnCode,
            gstRateBps,
            isFeatured,
            isActive,
            attributes: {},
            initialSku,
            initialVariantTitle,
            initialMrpPaise: mrpPaise,
            initialPricePaise: pricePaise,
            initialWeightGrams: weightGrams ? Number(weightGrams) : null,
            initialStockQty: Number(initialStockQty || 0),
          });

          if (!result.success) {
            setErrorMsg(result.error.message);
            return;
          }
          productId = result.data.id;
          setCreatedProductId(productId);
        }

        if (initialImage) {
          await uploadInitialProductImage(productId, initialImage);
        }

        router.push(`/admin/products/${productId}`);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Failed to finish creating product and uploading image.',
        );
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Product Details</CardTitle>
          <CardDescription>
            Core catalogue information, category assignment, and GST metadata.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField id="prod-name" label="Product Name" required>
            <Input
              id="prod-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSlug(slugify(e.target.value));
              }}
              placeholder="Pure Bhimseni Camphor"
            />
          </FormField>

          <FormField id="prod-slug" label="URL Slug" required>
            <Input
              id="prod-slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="pure-bhimseni-camphor"
            />
          </FormField>

          <FormField id="prod-cat" label="Category" required>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger id="prod-cat" className="w-full">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField id="prod-brand" label="Brand">
            <Input
              id="prod-brand"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Thuljaiah Essentials"
            />
          </FormField>

          <FormField id="prod-hsn" label="HSN Code (4-8 digits)">
            <Input
              id="prod-hsn"
              value={hsnCode}
              onChange={(e) => setHsnCode(e.target.value)}
              placeholder="2914"
            />
          </FormField>

          <FormField id="prod-gst" label="GST Rate (%)">
            <Input
              id="prod-gst"
              type="number"
              min="0"
              max="28"
              step="0.01"
              value={gstRatePercent}
              onChange={(e) => setGstRatePercent(e.target.value)}
            />
          </FormField>

          <div className="sm:col-span-2">
            <FormField id="prod-short" label="Short Description">
              <Input
                id="prod-short"
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
              />
            </FormField>
          </div>

          <div className="sm:col-span-2">
            <FormField id="prod-desc" label="Full Description">
              <Textarea
                id="prod-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </FormField>
          </div>

          <div className="flex flex-wrap gap-6 sm:col-span-2">
            <div className="flex items-center gap-2">
              <Checkbox
                id="prod-active"
                checked={isActive}
                onCheckedChange={(c) => setIsActive(c === true)}
              />
              <Label htmlFor="prod-active" className="font-normal">
                Active in storefront
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="prod-featured"
                checked={isFeatured}
                onCheckedChange={(c) => setIsFeatured(c === true)}
              />
              <Label htmlFor="prod-featured" className="font-normal">
                Featured on homepage
              </Label>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">
            Initial Default Variant & Pricing
          </CardTitle>
          <CardDescription>
            Every product starts with a unique SKU, tax-inclusive MRP, selling
            price in ₹, and initial stock count.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <FormField id="var-sku" label="SKU" required>
            <Input
              id="var-sku"
              value={initialSku}
              onChange={(e) => setInitialSku(e.target.value.toUpperCase())}
              placeholder="PUJA-CAM-100G"
            />
          </FormField>

          <FormField id="var-title" label="Pack / Variant Title" required>
            <Input
              id="var-title"
              value={initialVariantTitle}
              onChange={(e) => setInitialVariantTitle(e.target.value)}
              placeholder="100g Jar"
            />
          </FormField>

          <FormField id="var-weight" label="Weight (grams)">
            <Input
              id="var-weight"
              type="number"
              min="1"
              value={weightGrams}
              onChange={(e) => setWeightGrams(e.target.value)}
              placeholder="130"
            />
          </FormField>

          <FormField id="var-mrp" label="MRP (₹)" required>
            <Input
              id="var-mrp"
              type="number"
              min="0.01"
              step="0.01"
              value={mrpInr}
              onChange={(e) => setMrpInr(e.target.value)}
              placeholder="199.00"
            />
          </FormField>

          <FormField id="var-price" label="Selling Price (₹)" required>
            <Input
              id="var-price"
              type="number"
              min="0.01"
              step="0.01"
              value={priceInr}
              onChange={(e) => setPriceInr(e.target.value)}
              placeholder="165.00"
            />
          </FormField>

          <FormField id="var-stock" label="Initial Stock Qty">
            <Input
              id="var-stock"
              type="number"
              min="0"
              value={initialStockQty}
              onChange={(e) => setInitialStockQty(e.target.value)}
            />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-serif text-xl">
            <ImagePlus className="size-5 text-primary" />
            Primary Product Image (Optional)
          </CardTitle>
          <CardDescription>
            Upload a JPEG, PNG, or WebP product photo (up to 5 MB) directly to
            Supabase Storage. You can add more gallery images afterwards.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField id="create-img-file" label="Image File">
            <Input
              ref={imageInputRef}
              id="create-img-file"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={(e) =>
                handleInitialImageChange(e.target.files?.[0] ?? null)
              }
            />
          </FormField>
          <FormField id="create-img-alt" label="Image Alt Text">
            <Input
              id="create-img-alt"
              value={imageAltText}
              onChange={(e) => setImageAltText(e.target.value)}
              placeholder="Front view of product"
            />
          </FormField>
          {imagePreviewUrl && initialImage && (
            <div className="flex items-center gap-3 rounded-lg border border-border bg-secondary/25 p-2.5 sm:col-span-2">
              <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-secondary/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imagePreviewUrl}
                  alt="Selected product preview"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1 text-xs">
                <p className="truncate font-medium text-foreground">
                  {initialImage.name}
                </p>
                <p className="text-muted-foreground">
                  {(initialImage.size / 1024).toFixed(0)} KB · Will upload as
                  primary image
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setInitialImage(null);
                  setImagePreviewUrl(null);
                  if (imageInputRef.current) {
                    imageInputRef.current.value = '';
                  }
                }}
              >
                Clear
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {errorMsg && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs">{errorMsg}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending
            ? initialImage
              ? 'Creating product & uploading image...'
              : 'Creating product...'
            : createdProductId
              ? 'Retry Image Upload'
              : initialImage
                ? 'Create Product & Upload Image'
                : 'Create Product'}
        </Button>
        {createdProductId && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => router.push(`/admin/products/${createdProductId}`)}
          >
            Open Created Product
          </Button>
        )}
      </div>
    </form>
  );
}
