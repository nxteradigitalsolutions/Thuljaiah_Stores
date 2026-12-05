import Link from 'next/link';
import { ArrowLeft, Compass, ShoppingBag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { STORE_CATEGORIES } from '@/data/storefront-catalog';
import { STORE_THEME } from '@/lib/theme';

export default function RootNotFound() {
  return (
    <main className="mx-auto flex min-h-[75vh] max-w-2xl items-center px-4 py-16 sm:px-6">
      <Card className="animate-enter w-full rounded-2xl border-border/60 bg-card shadow-lg">
        <CardContent className="flex flex-col items-center p-8 text-center sm:p-10">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-saffron-glow/55 bg-marigold-tint px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-secondary-accent">
            <Compass className="size-3.5 text-saffron-glow" />
            Error 404 · Page Not Found
          </span>

          <h1 className="mt-4 font-serif text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            We couldn&apos;t find that page
          </h1>

          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            The link you followed may be outdated or moved. Explore our Puja,
            Kirana, and Ayurvedic essentials below or return to the homepage.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button asChild className="rounded-full px-6 font-semibold shadow-sm">
              <Link href="/">
                <ArrowLeft className="size-4" />
                Back to Thuljaiah Stores
              </Link>
            </Button>
            <Button
              variant="outline"
              asChild
              className="rounded-full px-6 font-semibold"
            >
              <Link href="/products">
                <ShoppingBag className="size-4" />
                Browse All Products
              </Link>
            </Button>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-2 border-t border-border/50 pt-5">
            {STORE_CATEGORIES.map((category) => (
              <Link
                key={category.id}
                href={`/categories/${category.slug}`}
                className="rounded-full bg-secondary px-3.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-indigo-tint hover:text-primary"
              >
                {category.name}
              </Link>
            ))}
          </div>

          <p className="mt-5 text-xs text-muted-foreground">
            Need help? Email{' '}
            <a
              href={`mailto:${STORE_THEME.supportEmail}`}
              className="font-semibold text-primary hover:underline"
            >
              {STORE_THEME.supportEmail}
            </a>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
