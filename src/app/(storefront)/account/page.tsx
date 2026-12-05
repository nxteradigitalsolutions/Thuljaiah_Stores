import type { Metadata } from 'next';
import {
  AddressBookCard,
  ProfileEditorCard,
} from '@/components/account/account-forms';
import { getCustomerAccountData } from '@/modules/auth/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'My Account',
  description: 'Customer profile and saved delivery addresses.',
};

export default async function AccountProfilePage() {
  const { authUser, profile, addresses } = await getCustomerAccountData();

  return (
    <div className="space-y-6">
      <ProfileEditorCard profile={profile} email={authUser.email} />
      <AddressBookCard addresses={addresses} />
    </div>
  );
}
