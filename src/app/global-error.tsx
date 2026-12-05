'use client';

import { useEffect } from 'react';

export default function GlobalError({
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
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-stone-50 p-6 text-stone-900">
        <div className="w-full max-w-md rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Application Error</h1>
          <p className="mt-2 text-sm text-stone-600">
            A critical error occurred. Please reload or try again.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-4 inline-flex items-center rounded-md bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
