import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/shared/empty-state';

export default function AdminNotFound() {
  return (
    <EmptyState
      icon={<ShieldAlert className="size-6" />}
      title="Admin resource not found"
      description="The requested administration page or record could not be found."
      action={
        <Button asChild>
          <Link href="/admin">Back to Admin Overview</Link>
        </Button>
      }
    />
  );
}
