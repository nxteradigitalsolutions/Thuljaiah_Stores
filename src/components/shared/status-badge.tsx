import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  pending_payment: {
    label: 'Awaiting Payment',
    className: 'border-transparent bg-warning-container text-on-warning-container',
  },
  confirmed: {
    label: 'Confirmed',
    className: 'border-transparent bg-info-container text-on-info-container',
  },
  packed: {
    label: 'Packed',
    className: 'border-transparent bg-indigo-tint text-primary',
  },
  shipped: {
    label: 'Dispatched',
    className: 'border-transparent bg-indigo-tint text-primary',
  },
  delivered: {
    label: 'Delivered',
    className: 'border-transparent bg-success-container text-on-success-container',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'border-transparent bg-lotus-tint text-destructive',
  },
  expired: {
    label: 'Expired',
    className: 'border-border bg-muted text-muted-foreground',
  },
  paid: {
    label: 'Paid',
    className: 'border-transparent bg-success-container text-on-success-container',
  },
  captured: {
    label: 'Captured',
    className: 'border-transparent bg-success-container text-on-success-container',
  },
  cod_pending: {
    label: 'COD Pending',
    className: 'border-transparent bg-warning-container text-on-warning-container',
  },
  cod_collected: {
    label: 'COD Collected',
    className: 'border-transparent bg-success-container text-on-success-container',
  },
  failed: {
    label: 'Failed',
    className: 'border-transparent bg-lotus-tint text-destructive',
  },
  partially_refunded: {
    label: 'Partially Refunded',
    className: 'border-transparent bg-warning-container text-on-warning-container',
  },
  refunded: {
    label: 'Refunded',
    className: 'border-transparent bg-indigo-tint text-primary',
  },
  pending: {
    label: 'Pending',
    className: 'border-transparent bg-warning-container text-on-warning-container',
  },
  processed: {
    label: 'Processed',
    className: 'border-transparent bg-success-container text-on-success-container',
  },
  submitted: {
    label: 'Submitted',
    className: 'border-transparent bg-warning-container text-on-warning-container',
  },
  reviewing: {
    label: 'Reviewing List',
    className: 'border-transparent bg-info-container text-on-info-container',
  },
  quoted: {
    label: 'Quote Ready',
    className: 'border-transparent bg-marigold-tint text-secondary-accent',
  },
  dispatched: {
    label: 'Dispatched',
    className: 'border-transparent bg-indigo-tint text-primary',
  },
};

export function StatusBadge({ status }: { status: string }) {
  const config = STATUS_STYLES[status] ?? {
    label: status.replaceAll('_', ' '),
    className: 'border-border bg-secondary text-secondary-foreground',
  };

  return (
    <Badge
      variant="outline"
      className={cn('rounded-full px-3 py-0.5 text-[11px] font-semibold capitalize', config.className)}
    >
      {config.label}
    </Badge>
  );
}
