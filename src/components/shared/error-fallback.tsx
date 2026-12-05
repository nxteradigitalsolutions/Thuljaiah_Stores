'use client';

import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

interface ErrorFallbackProps {
  title?: string;
  description?: string;
  digest?: string;
  onRetry?: () => void;
  homeHref?: string;
}

export function ErrorFallback({
  title = 'Something went wrong',
  description = 'An unexpected error occurred while loading this page. Please try again.',
  digest,
  onRetry,
  homeHref = '/',
}: ErrorFallbackProps) {
  return (
    <div className="mx-auto flex min-h-[50vh] w-full max-w-lg items-center justify-center px-4 py-12">
      <div className="w-full space-y-4">
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>{title}</AlertTitle>
          <AlertDescription>
            <p>{description}</p>
            {digest && (
              <p className="mt-1 font-mono text-xs opacity-80">
                Reference: {digest}
              </p>
            )}
          </AlertDescription>
        </Alert>

        <div className="flex flex-wrap items-center gap-3">
          {onRetry && (
            <Button type="button" onClick={onRetry}>
              <RotateCcw className="size-4" />
              Try again
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link href={homeHref}>Return home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
