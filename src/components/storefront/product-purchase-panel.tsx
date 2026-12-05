'use client';

import { useState } from 'react';
import { CheckCircle2, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { PriceDisplay } from '@/components/shared/price-display';
import { QuantitySelector } from '@/components/shared/quantity-selector';
import { useCart } from '@/components/storefront/cart-provider';
import {
  getDefaultVariant,
  getPrimaryImage,
  type StoreProduct,
} from '@/data/storefront-catalog';
import { formatInrFromPaise } from '@/lib/money';
import { cn } from '@/lib/utils';

export function ProductPurchasePanel({ product }: { product: StoreProduct }) {
  const { addItem } = useCart();
  const defaultVariant = getDefaultVariant(product);
  const primaryImage = getPrimaryImage(product);

  const [selectedVariantId, setSelectedVariantId] = useState(defaultVariant.id);
  const [quantity, setQuantity] = useState(1);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? defaultVariant;

  const isOutOfStock = selectedVariant.availableQty <= 0;
  const maxQty = Math.max(1, Math.min(99, selectedVariant.availableQty));
  const savingsPaise = Math.max(
    0,
    selectedVariant.mrpPaise - selectedVariant.pricePaise,
  );
  const gstLabel =
    product.gstRateBps === 0
      ? '0% GST (Exempt)'
      : `Inclusive of ${(product.gstRateBps / 100).toFixed(0)}% GST`;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <PriceDisplay
          pricePaise={selectedVariant.pricePaise}
          mrpPaise={selectedVariant.mrpPaise}
          className="text-2xl sm:text-3xl"
        />
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{gstLabel}</span>
          {savingsPaise > 0 && (
            <Badge variant="secondary" className="text-emerald-800">
              You save {formatInrFromPaise(savingsPaise)}
            </Badge>
          )}
          <span>• SKU: {selectedVariant.sku}</span>
        </div>
      </div>

      <Separator />

      <div className="space-y-2.5">
        <span className="text-sm font-medium text-foreground">
          Pack Size / Variant
        </span>
        <div
          className="flex flex-wrap gap-2.5"
          role="radiogroup"
          aria-label="Select product variant"
        >
          {product.variants.map((variant) => {
            const isSelected = variant.id === selectedVariant.id;
            const soldOut = variant.availableQty <= 0;
            return (
              <button
                key={variant.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  setSelectedVariantId(variant.id);
                  setQuantity(1);
                }}
                className={cn(
                  'rounded-lg border px-4 py-2 text-left text-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isSelected
                    ? 'border-primary bg-primary/10 font-semibold text-foreground'
                    : 'border-border bg-card text-foreground hover:border-primary/40',
                  soldOut && 'opacity-60',
                )}
              >
                <div>{variant.title}</div>
                <div className="text-xs font-normal text-muted-foreground tabular-nums">
                  {formatInrFromPaise(variant.pricePaise)}
                  {soldOut ? ' · Out of stock' : ''}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {isOutOfStock ? (
          <Badge variant="destructive">Currently Out of Stock</Badge>
        ) : selectedVariant.availableQty <= 5 ? (
          <Badge
            variant="outline"
            className="border-amber-300 bg-amber-50 text-amber-900"
          >
            Low stock — only {selectedVariant.availableQty} left
          </Badge>
        ) : (
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
            <CheckCircle2 className="size-4" />
            In stock and ready to pack
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <QuantitySelector
          quantity={quantity}
          min={1}
          max={maxQty}
          disabled={isOutOfStock}
          itemLabel={product.name}
          onChange={setQuantity}
          className="h-11 sm:w-36"
        />

        <Button
          type="button"
          size="lg"
          disabled={isOutOfStock}
          onClick={() =>
            addItem(
              {
                productId: product.id,
                productSlug: product.slug,
                productName: product.name,
                variantId: selectedVariant.id,
                variantTitle: selectedVariant.title,
                sku: selectedVariant.sku,
                imageUrl: primaryImage.url,
                unitPricePaise: selectedVariant.pricePaise,
                unitMrpPaise: selectedVariant.mrpPaise,
                availableQty: selectedVariant.availableQty,
              },
              quantity,
            )
          }
          className="h-11 flex-1 text-base"
        >
          <ShoppingBag className="size-4" />
          {isOutOfStock
            ? 'Out of Stock'
            : `Add to Cart · ${formatInrFromPaise(selectedVariant.pricePaise * quantity)}`}
        </Button>
      </div>

      <div className="grid gap-3 rounded-xl border border-border bg-secondary/35 p-4 text-xs text-muted-foreground sm:grid-cols-2">
        <div className="flex items-start gap-2.5">
          <Truck className="mt-0.5 size-4 shrink-0 text-primary" />
          <div>
            <p className="font-medium text-foreground">
              Free delivery above ₹499
            </p>
            <p>Flat ₹49 shipping on smaller baskets.</p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          <div>
            <p className="font-medium text-foreground">Razorpay UPI & COD</p>
            <p>Freshly packed by Thuljaiah Stores.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
