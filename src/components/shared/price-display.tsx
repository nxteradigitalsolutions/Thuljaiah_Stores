import { formatInrFromPaise } from '@/lib/money';
import { cn } from '@/lib/utils';

interface PriceDisplayProps {
  pricePaise: number;
  mrpPaise?: number;
  className?: string;
}

export function PriceDisplay({
  pricePaise,
  mrpPaise,
  className,
}: PriceDisplayProps) {
  const hasDiscount = typeof mrpPaise === 'number' && mrpPaise > pricePaise;

  return (
    <div className={cn('inline-flex items-baseline gap-2', className)}>
      <span className="font-semibold text-foreground tabular-nums">
        {formatInrFromPaise(pricePaise)}
      </span>
      {hasDiscount && (
        <span className="text-xs text-muted-foreground line-through tabular-nums">
          {formatInrFromPaise(mrpPaise)}
        </span>
      )}
    </div>
  );
}
