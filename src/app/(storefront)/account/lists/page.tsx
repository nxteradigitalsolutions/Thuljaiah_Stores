import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertCircle, Camera, ClipboardList } from 'lucide-react';
import { CustomerListConfirmButton } from '@/components/account/customer-list-confirm-button';
import { EmptyState } from '@/components/shared/empty-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatInrFromPaise } from '@/lib/money';
import { listCustomerListRequests } from '@/modules/list-orders/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'My Scanned Lists',
  description:
    'Track your uploaded shopping lists, noted item breakdowns, quotes, and doorstep delivery status.',
};

export default async function AccountListsPage() {
  const { schemaReady, requests } = await listCustomerListRequests();

  if (!schemaReady) {
    return (
      <Alert>
        <AlertCircle className="size-4" />
        <AlertTitle>Shopping List tracking is finishing setup</AlertTitle>
        <AlertDescription className="text-xs">
          Please try again shortly once the database migration for scanned
          shopping lists is completed.
        </AlertDescription>
      </Alert>
    );
  }

  if (requests.length === 0) {
    return (
      <EmptyState
        icon={<ClipboardList className="size-6" />}
        title="No scanned shopping lists yet"
        description="Snap a photo of your handwritten Puja or Kirana list and our store team will prepare and deliver everything for you."
        action={
          <Button asChild className="rounded-full px-6">
            <Link href="/scan-list">
              <Camera className="size-4" />
              Scan / Upload a List
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-bold text-foreground">
            Submitted Shopping Lists
          </h2>
          <p className="text-xs text-muted-foreground">
            See itemized pricing prepared by our store team and delivery progress.
          </p>
        </div>
        <Button asChild size="sm" className="rounded-full">
          <Link href="/scan-list">
            <Camera className="size-4" />
            New List Photo
          </Link>
        </Button>
      </div>

      {requests.map((req) => (
        <Card key={req.id} className="overflow-hidden border-border/70">
          <CardHeader className="flex flex-col gap-3 border-b border-border/50 bg-secondary/20 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="font-mono text-sm font-bold">
                  {req.requestNumber}
                </CardTitle>
                <StatusBadge status={req.status} />
              </div>
              <p className="text-xs text-muted-foreground">
                Submitted {new Date(req.createdAt).toLocaleString('en-IN')} ·{' '}
                {req.deliveryAddress.line1}, {req.deliveryAddress.city} -{' '}
                {req.deliveryAddress.postalCode}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-muted-foreground">Quoted / Order Total</p>
              <p className="font-serif text-lg font-bold text-primary tabular-nums">
                {req.quotedTotalPaise > 0
                  ? formatInrFromPaise(req.quotedTotalPaise)
                  : 'Pending Quote'}
              </p>
            </div>
          </CardHeader>

          <CardContent className="space-y-4 p-6">
            <div className="grid gap-5 md:grid-cols-12">
              {req.imageSignedUrl && (
                <div className="md:col-span-4">
                  <a
                    href={req.imageSignedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block overflow-hidden rounded-xl border border-border bg-secondary/20"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={req.imageSignedUrl}
                      alt={`Uploaded list ${req.requestNumber}`}
                      className="max-h-56 w-full object-contain"
                    />
                  </a>
                </div>
              )}

              <div
                className={
                  req.imageSignedUrl ? 'space-y-3 md:col-span-8' : 'space-y-3 md:col-span-12'
                }
              >
                {req.customerNotes && (
                  <p className="rounded-lg bg-secondary/35 px-3 py-2 text-xs text-foreground">
                    <span className="font-semibold">Your Note:</span>{' '}
                    {req.customerNotes}
                  </p>
                )}

                {req.adminNotes && (
                  <p className="rounded-lg border border-primary/20 bg-indigo-tint/40 px-3 py-2 text-xs text-foreground">
                    <span className="font-semibold text-primary">
                      Store Update:
                    </span>{' '}
                    {req.adminNotes}
                  </p>
                )}

                {req.items.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full min-w-[420px] text-left text-xs">
                      <thead className="bg-secondary/40 text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Item</th>
                          <th className="px-3 py-2">Qty / Unit</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {req.items.map((item) => (
                          <tr key={item.id}>
                            <td className="px-3 py-2 font-medium text-foreground">
                              {item.itemName}
                            </td>
                            <td className="px-3 py-2 text-muted-foreground">
                              {item.quantityText}
                            </td>
                            <td className="px-3 py-2">
                              {item.isAvailable ? (
                                <span className="text-emerald-700 font-medium">
                                  In Stock
                                </span>
                              ) : (
                                <span className="text-destructive font-medium">
                                  Unavailable
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums">
                              {item.isAvailable
                                ? formatInrFromPaise(item.lineTotalPaise)
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Our store team is currently noting down your items and
                    preparing the price breakdown.
                  </p>
                )}

                {req.status === 'quoted' && (
                  <div className="pt-1">
                    <CustomerListConfirmButton listRequestId={req.id} />
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
