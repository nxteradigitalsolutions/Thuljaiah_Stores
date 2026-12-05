import Link from 'next/link';
import type { ReactNode } from 'react';
import { Store } from 'lucide-react';
import { STORE_THEME } from '@/lib/theme';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-secondary/40 px-4 py-10">
      <Link href="/" className="mb-6 flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
          <Store className="size-5" />
        </span>
        <span className="font-serif text-xl font-semibold text-foreground">
          {STORE_THEME.brandName}
        </span>
      </Link>
      <main className="w-full max-w-md">{children}</main>
    </div>
  );
}
