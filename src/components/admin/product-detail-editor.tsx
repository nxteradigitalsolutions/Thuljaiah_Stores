'use client';

import { useRef, useState, useTransition } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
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
import { formatInrFromPaise } from '@/lib/money';
import {
  deleteProductImageAction,
  saveProductVariantAction,
  updateProductAction,
} from '@/modules/catalogue/actions';
import { validateClientImageFile } from '@/modules/catalogue/schema';
import type {
  AdminProductDetail,
  AdminProductImageDetail,
  AdminVariantDetail,
} from '@/modules/catalogue/types';
import type { CategoryRecord } from '@/modules/categories/types';

export function ProductDetailEditor({
  product,
  categories,
}: {
  product: AdminProductDetail;
  categories: CategoryRecord[];
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(product.name);
  const [slug, setSlug] = useState(product.slug);
  const [categoryId, setCategoryId] = useState(product.categoryId);
  const [brand, setBrand] = useState(product.brand ?? '');
  const [hsnCode, setHsnCode] = useState(product.hsnCode ?? '');
  const [gstPercent, setGstPercent] = useState(
    String(product.gstRateBps / 100),
  );
  const [shortDescription, setShortDescription] = useState(
    product.shortDescription ?? '',
  );
  const [description, setDescription] = useState(product.description ?? '');
  const [isFeatured, setIsFeatured] = useState(product.isFeatured);
  const [isActive, setIsActive] = useState(product.isActive);

  // Variant editor state
  const [editingVariantId, setEditingVariantId] = useState<string | undefined>(
    undefined,
  );
  const [sku, setSku] = useState('');
  const [variantTitle, setVariantTitle] = useState('');
  const [mrpInr, setMrpInr] = useState('');
  const [priceInr, setPriceInr] = useState('');
  const [weightGrams, setWeightGrams] = useState('');
  const [isDefaultVariant, setIsDefaultVariant] = useState(false);
  const [isActiveVariant, setIsActiveVariant] = useState(true);

  // Image upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [altText, setAltText] = useState('');
  const [isPrimaryImg, setIsPrimaryImg] = useState(product.images.length === 0);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageNotice, setImageNotice] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function loadVariantForEdit(v: AdminVariantDetail) {
    setEditingVariantId(v.id);
    setSku(v.sku);
    setVariantTitle(v.title);
    setMrpInr((v.mrpPaise / 100).toFixed(2));
    setPriceInr((v.pricePaise / 100).toFixed(2));
    setWeightGrams(v.weightGrams ? String(v.weightGrams) : '');
    setIsDefaultVariant(v.isDefault);
    setIsActiveVariant(v.isActive);
  }

  function resetVariantForm() {
    setEditingVariantId(undefined);
    setSku('');
    setVariantTitle('');
    setMrpInr('');
    setPriceInr('');
    setWeightGrams('');
    setIsDefaultVariant(false);
    setIsActiveVariant(true);
  }

  function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);

    startTransition(async () => {
      const result = await updateProductAction(product.id, {
        categoryId,
        name,
        slug,
        shortDescription,
        description,
        brand,
        hsnCode,
        gstRateBps: Math.round(Number(gstPercent || 0) * 100),
        isFeatured,
        isActive,
        attributes: product.attributes,
      });

      if (!result.success) {
        setErrorMsg(result.error.message);
        return;
      }
      setNotice('Product details saved and storefront cache revalidated.');
      router.refresh();
    });
  }

  function handleSaveVariant(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);

    startTransition(async () => {
      const result = await saveProductVariantAction({
        id: editingVariantId,
        productId: product.id,
        sku,
        title: variantTitle,
        mrpPaise: Math.round(Number(mrpInr) * 100),
        pricePaise: Math.round(Number(priceInr) * 100),
        weightGrams: weightGrams ? Number(weightGrams) : null,
        isDefault: isDefaultVariant,
        isActive: isActiveVariant,
        sortOrder: 0,
      });

      if (!result.success) {
        setErrorMsg(result.error.message);
        return;
      }

      setNotice(editingVariantId ? 'Variant updated.' : 'New variant created.');
      resetVariantForm();
      router.refresh();
    });
  }

  function handleFileSelected(file: File | null) {
    setImageError(null);
    setImageNotice(null);
    setSelectedFile(file);

    if (!file) {
      setPreviewDataUrl(null);
      return;
    }

    const clientErr = validateClientImageFile(file);
    if (clientErr) {
      setImageError(clientErr);
      setPreviewDataUrl(null);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setPreviewDataUrl(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.readAsDataURL(file);
  }

  async function handleImageUpload(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);
    setImageNotice(null);
    setImageError(null);

    const validationError = validateClientImageFile(selectedFile);
    if (validationError || !selectedFile) {
      setImageError(validationError ?? 'Select an image file first.');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('altText', altText || name);
    formData.append('isPrimary', String(isPrimaryImg));

    setIsUploadingImage(true);
    try {
      const response = await fetch(`/api/admin/products/${product.id}/images`, {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as
        | { success: true; data: AdminProductImageDetail; message?: string }
        | { success: false; error?: { message?: string } }
        | null;

      if (!response.ok || !payload || !payload.success) {
        const message =
          (payload && !payload.success && payload.error?.message) ||
          `Upload failed (${response.status}). Ensure you are signed in as admin and the file is under 5 MB.`;
        setImageError(message);
        setErrorMsg(message);
        return;
      }

      setSelectedFile(null);
      setPreviewDataUrl(null);
      setAltText('');
      setIsPrimaryImg(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setImageNotice('Product image uploaded to Supabase Storage.');
      setNotice('Product image uploaded to Supabase Storage.');
      router.refresh();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Upload failed. Check your connection and try again.';
      setImageError(message);
      setErrorMsg(message);
    } finally {
      setIsUploadingImage(false);
    }
  }

  return (
    <div className="space-y-8">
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
            Product Information
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProduct} className="grid gap-4 sm:grid-cols-2">
            <FormField id="edit-name" label="Product Name" required>
              <Input
                id="edit-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </FormField>
            <FormField id="edit-slug" label="Slug" required>
              <Input
                id="edit-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
              />
            </FormField>
            <FormField id="edit-cat" label="Category" required>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger id="edit-cat" className="w-full">
                  <SelectValue />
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
            <FormField id="edit-brand" label="Brand">
              <Input
                id="edit-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </FormField>
            <FormField id="edit-hsn" label="HSN Code">
              <Input
                id="edit-hsn"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
              />
            </FormField>
            <FormField id="edit-gst" label="GST Rate (%)">
              <Input
                id="edit-gst"
                type="number"
                min="0"
                max="28"
                step="0.01"
                value={gstPercent}
                onChange={(e) => setGstPercent(e.target.value)}
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField id="edit-short" label="Short Description">
                <Input
                  id="edit-short"
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                />
              </FormField>
            </div>
            <div className="sm:col-span-2">
              <FormField id="edit-desc" label="Description">
                <Textarea
                  id="edit-desc"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </FormField>
            </div>
            <div className="flex flex-wrap gap-6 sm:col-span-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="edit-active"
                  checked={isActive}
                  onCheckedChange={(c) => setIsActive(c === true)}
                />
                <Label htmlFor="edit-active" className="font-normal">
                  Active on storefront
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="edit-featured"
                  checked={isFeatured}
                  onCheckedChange={(c) => setIsFeatured(c === true)}
                />
                <Label htmlFor="edit-featured" className="font-normal">
                  Featured product
                </Label>
              </div>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Saving...' : 'Save Product Details'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">
            Variants, SKUs & Pricing ({product.variants.length})
          </CardTitle>
          <CardDescription>
            SKUs must be globally unique. Selling price must not exceed MRP.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2.5">
            {product.variants.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {v.title}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {v.sku}
                    </span>
                    {v.isDefault && <Badge variant="secondary">Default</Badge>}
                    {!v.isActive && <Badge variant="outline">Inactive</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    Price: {formatInrFromPaise(v.pricePaise)} · MRP:{' '}
                    {formatInrFromPaise(v.mrpPaise)} · Available Stock:{' '}
                    {v.availableQty} (Reserved {v.reservedQty})
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => loadVariantForEdit(v)}
                >
                  <Pencil className="size-3.5" />
                  Edit
                </Button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleSaveVariant}
            className="grid gap-4 rounded-xl border border-dashed border-border bg-secondary/25 p-4 sm:grid-cols-3"
          >
            <div className="sm:col-span-3 flex items-center justify-between">
              <span className="text-sm font-semibold">
                {editingVariantId ? 'Edit Variant' : 'Add Variant'}
              </span>
              {editingVariantId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={resetVariantForm}
                >
                  Cancel edit
                </Button>
              )}
            </div>

            <FormField id="v-sku" label="SKU" required>
              <Input
                id="v-sku"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                placeholder="PUJA-CAM-500G"
              />
            </FormField>
            <FormField id="v-title" label="Title" required>
              <Input
                id="v-title"
                value={variantTitle}
                onChange={(e) => setVariantTitle(e.target.value)}
                placeholder="500g Jar"
              />
            </FormField>
            <FormField id="v-weight" label="Weight (g)">
              <Input
                id="v-weight"
                type="number"
                min="1"
                value={weightGrams}
                onChange={(e) => setWeightGrams(e.target.value)}
              />
            </FormField>
            <FormField id="v-mrp" label="MRP (₹)" required>
              <Input
                id="v-mrp"
                type="number"
                step="0.01"
                min="0.01"
                value={mrpInr}
                onChange={(e) => setMrpInr(e.target.value)}
              />
            </FormField>
            <FormField id="v-price" label="Selling Price (₹)" required>
              <Input
                id="v-price"
                type="number"
                step="0.01"
                min="0.01"
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
              />
            </FormField>

            <div className="flex flex-col justify-end gap-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="v-default"
                  checked={isDefaultVariant}
                  onCheckedChange={(c) => setIsDefaultVariant(c === true)}
                />
                <Label htmlFor="v-default" className="text-xs font-normal">
                  Default variant
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="v-active"
                  checked={isActiveVariant}
                  onCheckedChange={(c) => setIsActiveVariant(c === true)}
                />
                <Label htmlFor="v-active" className="text-xs font-normal">
                  Active
                </Label>
              </div>
            </div>

            <div className="sm:col-span-3">
              <Button type="submit" size="sm" disabled={isPending}>
                <Plus className="size-4" />
                {editingVariantId ? 'Update Variant' : 'Add Variant'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">
            Product Images ({product.images.length})
          </CardTitle>
          <CardDescription>
            Images upload securely to the Supabase Storage `product-images`
            bucket (JPEG, PNG, WebP up to 5 MB).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {imageError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">{imageError}</AlertDescription>
            </Alert>
          )}
          {imageNotice && (
            <Alert>
              <CheckCircle2 className="size-4 text-emerald-700" />
              <AlertDescription className="text-xs">{imageNotice}</AlertDescription>
            </Alert>
          )}

          {product.images.length > 0 && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {product.images.map((img) => (
                <div
                  key={img.id}
                  className="overflow-hidden rounded-lg border border-border bg-card"
                >
                  <div className="relative aspect-square w-full bg-secondary/30">
                    <Image
                      src={img.url}
                      alt={img.altText || product.name}
                      fill
                      sizes="200px"
                      unoptimized={img.url.startsWith('http')}
                      className="object-cover"
                    />
                    {img.isPrimary && (
                      <Badge className="absolute top-2 left-2">Primary</Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 p-2">
                    <span className="truncate text-xs text-muted-foreground">
                      {img.altText || 'Image'}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={isPending || isUploadingImage}
                      onClick={() => {
                        setImageError(null);
                        setImageNotice(null);
                        startTransition(async () => {
                          const res = await deleteProductImageAction(img.id);
                          if (!res.success) {
                            setImageError(res.error.message);
                            setErrorMsg(res.error.message);
                          } else {
                            setImageNotice('Image deleted.');
                            setNotice('Image deleted.');
                            router.refresh();
                          }
                        });
                      }}
                      aria-label="Delete image"
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={handleImageUpload}
            className="grid gap-4 rounded-xl border border-dashed border-border bg-secondary/25 p-4 sm:grid-cols-3"
          >
            <FormField id="img-file" label="Image File" required>
              <Input
                ref={fileInputRef}
                id="img-file"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
              />
            </FormField>

            <FormField id="img-alt" label="Alt Text">
              <Input
                id="img-alt"
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Front view of jar"
              />
            </FormField>

            <div className="flex flex-col justify-end gap-3">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="img-primary"
                  checked={isPrimaryImg}
                  onCheckedChange={(c) => setIsPrimaryImg(c === true)}
                />
                <Label htmlFor="img-primary" className="text-xs font-normal">
                  Set as primary product image
                </Label>
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={isPending || isUploadingImage}
              >
                <ImagePlus className="size-4" />
                {isUploadingImage ? 'Uploading Image...' : 'Upload Image'}
              </Button>
            </div>

            {previewDataUrl && selectedFile && (
              <div className="flex items-center gap-3 rounded-lg border border-border bg-background p-2.5 sm:col-span-3">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-secondary/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewDataUrl}
                    alt="Selected product preview"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 text-xs">
                  <p className="truncate font-medium text-foreground">
                    {selectedFile.name}
                  </p>
                  <p className="text-muted-foreground">
                    {(selectedFile.size / 1024).toFixed(0)} KB · Ready to upload
                  </p>
                </div>
              </div>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
