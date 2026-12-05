import type { Metadata } from 'next';
import Link from 'next/link';
import {
  AlertCircle,
  Camera,
  ClipboardList,
  ExternalLink,
  Mail,
  Phone,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatInrFromPaise } from '@/lib/money';
import { cn, toMailtoHref, toTelHref } from '@/lib/utils';
import { LIST_STATUS_VALUES } from '@/modules/list-orders/schema';
import { listAdminListRequests } from '@/modules/list-orders/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin List Orders',
  description:
    'Review customer-captured shopping list photos, note down items and prices, and track doorstep delivery.',
};

export default async function AdminListOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const activeStatus = params.status?.trim() || 'all';
  const { schemaReady, requests } = await listAdminListRequests(activeStatus);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer List Orders"
        description="Inspect handwritten shopping list photos sent by customers, note down items & prices, and manage delivery."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/scan-list" target="_blank">
              Open Customer Scan Page
              <ExternalLink className="size-3.5" />
            </Link>
          </Button>
        }
      />

      {!schemaReady && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>One-Time Database Migration Needed</AlertTitle>
          <AlertDescription className="text-xs">
            Run{' '}
            <code className="font-mono font-semibold">
              supabase/migrations/20261205000001_shopping_list_requests.sql
            </code>{' '}
            once inside your Supabase Dashboard → SQL Editor to activate{' '}
            <code className="font-mono">list_requests</code> and{' '}
            <code className="font-mono">list_request_items</code> tables. The
            private <code className="font-mono">shopping-lists</code> Storage
            bucket is ready.
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap gap-2">
        {(['all', ...LIST_STATUS_VALUES] as const).map((status) => (
          <Link
            key={status}
            href={
              status === 'all'
                ? '/admin/list-orders'
                : `/admin/list-orders?status=${status}`
            }
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors',
              activeStatus === status
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            {status.replaceAll('_', ' ')}
          </Link>
        ))}
      </div>

      {requests.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <ClipboardList className="size-8 text-primary/70" />
            <p className="font-serif text-lg font-semibold text-foreground">
              No shopping list requests found
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              When customers capture or upload a handwritten grocery or Puja
              list at <code className="font-mono">/scan-list</code>, it will
              appear here with their photo and delivery details.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-border bg-secondary/35 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Request #</th>
                    <th className="px-4 py-3">Customer &amp; Contact</th>
                    <th className="px-4 py-3">Photo / Notes</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Noted Items</th>
                    <th className="px-4 py-3 text-right">Quoted Total</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {requests.map((req) => (
                    <tr key={req.id} className="hover:bg-secondary/20">
                      <td className="px-4 py-3 align-top">
                        <Link
                          href={`/admin/list-orders/${req.id}`}
                          className="font-mono text-xs font-bold text-primary hover:underline"
                        >
                          {req.requestNumber}
                        </Link>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {new Date(req.createdAt).toLocaleString('en-IN')}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-xs">
                        <p className="font-semibold text-foreground">
                          {req.customerName}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-muted-foreground">
                          <Phone className="size-3" />
                          <a
                            href={toTelHref(req.customerPhone)}
                            className="hover:text-primary hover:underline"
                          >
                            {req.customerPhone}
                          </a>
                        </p>
                        {req.customerEmail && (
                          <p className="mt-0.5 flex items-center gap-1 text-muted-foreground">
                            <Mail className="size-3" />
                            <a
                              href={toMailtoHref(req.customerEmail)}
                              className="hover:text-primary hover:underline"
                            >
                              {req.customerEmail}
                            </a>
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {req.deliveryAddress.city} ·{' '}
                          {req.deliveryAddress.postalCode}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-xs">
                        <div className="flex items-center gap-2">
                          {req.imageSignedUrl ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-tint px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                              <Camera className="size-3" />
                              Photo attached
                            </span>
                          ) : (
                            <span className="text-muted-foreground">
                              Text notes only
                            </span>
                          )}
                        </div>
                        {req.customerNotes && (
                          <p className="mt-1 line-clamp-2 max-w-xs text-[11px] text-muted-foreground">
                            {req.customerNotes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <StatusBadge status={req.status} />
                      </td>
                      <td className="px-4 py-3 align-top text-xs text-muted-foreground">
                        {req.itemCount} item{req.itemCount === 1 ? '' : 's'}
                      </td>
                      <td className="px-4 py-3 align-top text-right font-semibold tabular-nums">
                        {req.quotedTotalPaise > 0
                          ? formatInrFromPaise(req.quotedTotalPaise)
                          : '—'}
                      </td>
                      <td className="px-4 py-3 align-top text-right">
                        <Button size="xs" asChild>
                          <Link href={`/admin/list-orders/${req.id}`}>
                            Note Items &amp; Process
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
