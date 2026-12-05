'use client';

import { useEffect } from 'react';
import { ErrorFallback } from '@/components/shared/error-fallback';

export default function AdminError({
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
      title="Admin console error"
      description="An unexpected error occurred in the administration interface."
      onRetry={retry}
      homeHref="/admin"
    />
  );
}
