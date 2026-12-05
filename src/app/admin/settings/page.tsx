import type { Metadata } from 'next';
import { StoreSettingsForm } from '@/components/admin/store-settings-form';
import { PageHeader } from '@/components/shared/page-header';
import { getAdminStoreSettings } from '@/modules/admin/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Store Settings',
  description:
    'Configure shipping fees, free-delivery thresholds, Cash on Delivery limits, and reservation windows.',
};

export default async function AdminSettingsPage() {
  const settings = await getAdminStoreSettings();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Store Settings"
        description="Configure shipping fees, free-delivery thresholds, Cash on Delivery rules, and stock reservation timeouts."
      />
      <StoreSettingsForm settings={settings} />
    </div>
  );
}
