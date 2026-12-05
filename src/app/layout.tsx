import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { fontVariables } from '@/lib/fonts';
import { STORE_THEME } from '@/lib/theme';
import './globals.css';

function resolveMetadataBase(): URL {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit) {
    try {
      return new URL(explicit);
    } catch {
      // Fall back to Vercel/local URL if NEXT_PUBLIC_APP_URL is malformed
    }
  }
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();
  if (vercelHost) {
    return new URL(
      vercelHost.startsWith('http') ? vercelHost : `https://${vercelHost}`,
    );
  }
  return new URL('http://localhost:3000');
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: STORE_THEME.brandName,
    template: `%s | ${STORE_THEME.brandName}`,
  },
  description: STORE_THEME.tagline,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
