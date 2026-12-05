'use client';

import { useEffect } from 'react';
import { ErrorFallback } from '@/components/shared/error-fallback';

export default function AuthError({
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
      title="Authentication view error"
      description="Unable to render the authentication screen. Please try again."
      onRetry={retry}
      homeHref="/"
    />
  );
}
