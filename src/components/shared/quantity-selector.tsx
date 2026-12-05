'use client';

import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface QuantitySelectorProps {
  quantity: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  size?: 'sm' | 'md';
  itemLabel?: string;
  onChange: (nextQty: number) => void;
  className?: string;
}

export function QuantitySelector({
  quantity,
  min = 1,
  max = 99,
  disabled = false,
  size = 'md',
  itemLabel = 'item',
  onChange,
  className,
}: QuantitySelectorProps) {
  const isSmall = size === 'sm';

  return (
    <div
      className={cn(
        'inline-flex items-center justify-between rounded-lg border border-border bg-card',
        isSmall ? 'h-8 px-1' : 'h-10 px-1.5',
        className,
      )}
    >
      <button
        type="button"
        disabled={disabled || quantity <= min}
        onClick={() => onChange(Math.max(min, quantity - 1))}
        aria-label={`Decrease quantity of ${itemLabel}`}
        className={cn(
          'rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-40',
          isSmall ? 'p-1' : 'p-1.5',
        )}
      >
        <Minus className={isSmall ? 'size-3.5' : 'size-4'} />
      </button>

      <span
        className={cn(
          'text-center font-semibold tabular-nums text-foreground',
          isSmall ? 'min-w-7 text-xs' : 'min-w-8 text-sm',
        )}
        aria-live="polite"
      >
        {quantity}
      </span>

      <button
        type="button"
        disabled={disabled || quantity >= max}
        onClick={() => onChange(Math.min(max, quantity + 1))}
        aria-label={`Increase quantity of ${itemLabel}`}
        className={cn(
          'rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-40',
          isSmall ? 'p-1' : 'p-1.5',
        )}
      >
        <Plus className={isSmall ? 'size-3.5' : 'size-4'} />
      </button>
    </div>
  );
}
