'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { QuantitySelector } from '@/components/shared/quantity-selector';
import { formatInrFromPaise } from '@/lib/money';
import type { CartLineItem } from '@/modules/cart/types';

interface CartItemRowProps {
  item: CartLineItem;
  compact?: boolean;
  disabled?: boolean;
  onUpdateQuantity: (variantId: string, nextQty: number) => void;
  onRemove: (variantId: string) => void;
  onNavigate?: () => void;
}

export function CartItemRow({
  item,
  compact = false,
  disabled = false,
  onUpdateQuantity,
  onRemove,
  onNavigate,
}: CartItemRowProps) {
  if (compact) {
    return (
      <li className="flex gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/25">
        <Link
          href={`/products/${item.productSlug}`}
          onClick={onNavigate}
          className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-secondary/40"
        >
          <Image
            src={item.imageUrl}
            alt={item.productName}
            fill
            sizes="64px"
            className="object-cover"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/products/${item.productSlug}`}
              onClick={onNavigate}
              className="line-clamp-1 text-sm font-medium text-foreground hover:text-primary hover:underline"
            >
              {item.productName}
            </Link>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onRemove(item.variantId)}
              aria-label={`Remove ${item.productName}`}
              className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
          <p className="text-xs text-muted-foreground">{item.variantTitle}</p>

          <div className="mt-2 flex items-center justify-between gap-2">
            <QuantitySelector
              size="sm"
              min={0}
              max={Math.max(1, item.availableQty)}
              quantity={item.quantity}
              disabled={disabled}
              itemLabel={item.productName}
              onChange={(qty) => onUpdateQuantity(item.variantId, qty)}
            />
            <span className="text-sm font-semibold text-foreground tabular-nums">
              {formatInrFromPaise(item.lineTotalPaise)}
            </span>
          </div>
        </div>
      </li>
    );
  }

  return (
    <Card className="transition-colors hover:border-primary/25">
      <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <Link
          href={`/products/${item.productSlug}`}
          onClick={onNavigate}
          className="relative size-24 shrink-0 overflow-hidden rounded-lg bg-secondary/40"
        >
          <Image
            src={item.imageUrl}
            alt={item.productName}
            fill
            sizes="96px"
            className="object-cover"
          />
        </Link>

        <div className="min-w-0 flex-1 space-y-1">
          <Link
            href={`/products/${item.productSlug}`}
            onClick={onNavigate}
            className="font-serif text-lg font-semibold text-foreground hover:text-primary"
          >
            {item.productName}
          </Link>
          <p className="text-sm text-muted-foreground">
            {item.variantTitle} · SKU <span className="font-mono text-xs">{item.sku}</span>
          </p>
          <p className="text-sm font-medium text-foreground tabular-nums">
            {formatInrFromPaise(item.unitPricePaise)} each
          </p>
          <p className="text-xs text-muted-foreground">
            {item.availableQty > 0
              ? `${item.availableQty} available in stock`
              : 'Currently out of stock'}
          </p>
        </div>

        <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
          <QuantitySelector
            size="md"
            min={0}
            max={Math.max(1, item.availableQty)}
            quantity={item.quantity}
            disabled={disabled}
            itemLabel={item.productName}
            onChange={(qty) => onUpdateQuantity(item.variantId, qty)}
          />

          <div className="flex items-center gap-3">
            <span className="text-base font-semibold text-foreground tabular-nums">
              {formatInrFromPaise(item.lineTotalPaise)}
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onRemove(item.variantId)}
              aria-label={`Remove ${item.productName}`}
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
