import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ListOrderEditor } from '@/components/admin/list-order-editor';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import {
  getAdminListRequestDetail,
  listCatalogVariantsForListPicker,
} from '@/modules/list-orders/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Process List Order',
  description:
    'Inspect captured customer shopping list photo, itemize prices, and update delivery status.',
};

export default async function AdminListOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [{ schemaReady, detail }, catalogVariants] = await Promise.all([
    getAdminListRequestDetail(id),
    listCatalogVariantsForListPicker(),
  ]);

  if (!schemaReady || !detail) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`List Request ${detail.requestNumber}`}
        description={`Submitted on ${new Date(detail.createdAt).toLocaleString('en-IN')}`}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/list-orders">
              <ArrowLeft className="size-4" />
              Back to List Orders
            </Link>
          </Button>
        }
      />

      <ListOrderEditor
        initialDetail={detail}
        catalogVariants={catalogVariants}
      />
    </div>
  );
}
