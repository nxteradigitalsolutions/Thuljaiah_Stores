'use client';

import { useEffect } from 'react';
import { ErrorFallback } from '@/components/shared/error-fallback';

export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error instanceof Error && 'digest' in error && typeof error.digest === 'string'
      ? error.digest
      : undefined;

  return <ErrorFallback digest={digest} onRetry={retry} />;
}
