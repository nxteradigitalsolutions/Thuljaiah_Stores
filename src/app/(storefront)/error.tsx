'use client';

import { useEffect } from 'react';
import { ErrorFallback } from '@/components/shared/error-fallback';

export default function StorefrontError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorFallback
      title="Unable to load storefront"
      description="We encountered a problem loading this storefront section."
      onRetry={retry}
      homeHref="/"
    />
  );
}
