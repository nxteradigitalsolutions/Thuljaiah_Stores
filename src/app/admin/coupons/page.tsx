import type { Metadata } from 'next';
import { CouponsManager } from '@/components/admin/coupons-manager';
import { PageHeader } from '@/components/shared/page-header';
import { listAdminCoupons } from '@/modules/admin/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Coupons',
  description:
    'Manage promotional discount coupons, minimum order rules, usage caps, and expiry windows.',
};

export default async function AdminCouponsPage() {
  const coupons = await listAdminCoupons();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coupons & Promotions"
        description="Configure promotional discount codes, validity windows, usage caps, and minimum cart thresholds."
      />
      <CouponsManager coupons={coupons} />
    </div>
  );
}
