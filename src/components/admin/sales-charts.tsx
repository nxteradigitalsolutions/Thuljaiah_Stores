import { formatInrFromPaise } from '@/lib/money';
import type { DailySalesPoint, MonthlySalesPoint } from '@/modules/admin/types';

export function DailyRevenueChart({
  data,
  height = 180,
}: {
  data: DailySalesPoint[];
  height?: number;
}) {
  const maxRevenue = Math.max(100, ...data.map((d) => d.revenuePaise));
  const totalRevenue = data.reduce((sum, d) => sum + d.revenuePaise, 0);
  const totalOrders = data.reduce((sum, d) => sum + d.orderCount, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Last {data.length} days total:{' '}
          <strong className="font-semibold text-foreground tabular-nums">
            {formatInrFromPaise(totalRevenue)}
          </strong>{' '}
          ({totalOrders} {totalOrders === 1 ? 'order' : 'orders'})
        </span>
        <span>IST calendar days (excl. cancelled/expired/refunded)</span>
      </div>

      <div
        className="flex items-end gap-2 rounded-lg border border-border/50 bg-secondary/60 px-3.5 pt-6 pb-2.5"
        style={{ minHeight: `${height + 48}px` }}
        role="img"
        aria-label="Daily sales revenue bar chart"
      >
        {data.map((point) => {
          const pct = Math.round((point.revenuePaise / maxRevenue) * 100);
          const barPx =
            point.revenuePaise > 0
              ? Math.max(12, Math.round((pct / 100) * height))
              : 4;

          return (
            <div
              key={point.date}
              className="group flex flex-1 flex-col items-center gap-1.5"
              title={`${point.label}: ${formatInrFromPaise(point.revenuePaise)} (${point.orderCount} orders)`}
            >
              <div
                className="flex w-full flex-col items-center justify-end"
                style={{ height: `${height}px` }}
              >
                {point.revenuePaise > 0 && (
                  <span className="mb-1 hidden text-[10px] font-semibold text-primary tabular-nums sm:group-hover:block">
                    {formatInrFromPaise(point.revenuePaise)}
                  </span>
                )}
                <div
                  className={
                    point.revenuePaise > 0
                      ? 'animate-bar w-full max-w-8 rounded-t-md bg-gradient-to-t from-primary to-tertiary-container shadow-xs transition-opacity group-hover:opacity-90'
                      : 'w-full max-w-8 rounded-full bg-border/60'
                  }
                  style={{ height: `${barPx}px` }}
                />
              </div>
              <span className="truncate font-mono text-[10px] text-muted-foreground">
                {point.label.split(' ')[0]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MonthlyRevenueBars({ data }: { data: MonthlySalesPoint[] }) {
  const maxRevenue = Math.max(100, ...data.map((m) => m.revenuePaise));

  return (
    <div
      className="space-y-3"
      role="img"
      aria-label="Monthly sales revenue breakdown"
    >
      {data.map((point) => {
        const widthPct =
          point.revenuePaise > 0
            ? Math.max(6, Math.round((point.revenuePaise / maxRevenue) * 100))
            : 0;

        return (
          <div key={point.month} className="space-y-1.5 text-sm">
            <div className="flex items-center justify-between text-xs">
              <span
                className={
                  point.revenuePaise > 0
                    ? 'font-semibold text-primary'
                    : 'text-foreground'
                }
              >
                {point.label}
              </span>
              <span className="text-muted-foreground tabular-nums">
                {point.orderCount} {point.orderCount === 1 ? 'order' : 'orders'}{' '}
                ·{' '}
                <strong
                  className={
                    point.revenuePaise > 0
                      ? 'text-primary'
                      : 'font-medium text-foreground'
                  }
                >
                  {formatInrFromPaise(point.revenuePaise)}
                </strong>
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-saffron-glow transition-all"
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
