'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { customerConfirmListQuoteAction } from '@/modules/list-orders/actions';

export function CustomerListConfirmButton({
  listRequestId,
}: {
  listRequestId: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleConfirm() {
    setError(null);
    startTransition(async () => {
      const res = await customerConfirmListQuoteAction(listRequestId);
      if (!res.success) {
        setError(res.error.message);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-1.5">
      <Button
        type="button"
        size="sm"
        disabled={isPending}
        onClick={handleConfirm}
        className="rounded-full bg-primary px-4 text-primary-foreground"
      >
        <CheckCircle2 className="size-4" />
        {isPending ? 'Confirming...' : 'Confirm Quote & Deliver'}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
