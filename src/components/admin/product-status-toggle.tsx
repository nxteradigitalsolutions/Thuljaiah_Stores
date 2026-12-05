'use client';

import { useTransition } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { toggleProductStatusAction } from '@/modules/catalogue/actions';

export function ProductStatusToggle({
  productId,
  isActive,
}: {
  productId: string;
  isActive: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function performToggle() {
    return new Promise<void>((resolve) => {
      startTransition(async () => {
        await toggleProductStatusAction({
          id: productId,
          isActive: !isActive,
        });
        resolve();
      });
    });
  }

  if (!isActive) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="xs"
        disabled={isPending}
        onClick={() => void performToggle()}
      >
        {isPending ? '...' : 'Activate'}
      </Button>
    );
  }

  return (
    <ConfirmDialog
      trigger={
        <Button type="button" variant="ghost" size="xs" disabled={isPending}>
          {isPending ? '...' : 'Deactivate'}
        </Button>
      }
      title="Deactivate this product?"
      description="Deactivated products are hidden from customer storefront search and category listings, while preserving historical order snapshots."
      confirmLabel="Deactivate Product"
      isPending={isPending}
      onConfirm={performToggle}
    />
  );
}
