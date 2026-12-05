import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Clock,
  Leaf,
  Lock,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { TiltCard } from '@/components/shared/tilt-card';
import { CategoryCard } from '@/components/storefront/category-card';
import { NewsletterSection } from '@/components/storefront/newsletter-section';
import { ProductGrid } from '@/components/storefront/product-grid';
import { Button } from '@/components/ui/button';
import { STORE_CATEGORIES, type StoreCategory } from '@/data/storefront-catalog';
import { STORE_THEME } from '@/lib/theme';
import { cn } from '@/lib/utils';
import {
  listAllActivePublicProducts,
  listFeaturedPublicProducts,
  listNewArrivalPublicProducts,
} from '@/modules/catalogue/service';
import { listActiveCategoryTree } from '@/modules/categories/service';

export const metadata: Metadata = {
  title: 'Puja Items, Kirana Groceries & Ayurvedic Essentials',
  description:
    'Shop temple-grade Puja essentials, unpolished Kirana pantry staples, and classical Ayurvedic wellness products online from Thuljaiah Stores.',
};

const trustIndicators = [
  {
    title: 'Single-Vendor Quality',
    description:
      'Sourced, inspected, and packed directly from Thuljaiah Stores.',
    icon: ShieldCheck,
    iconBgClass: 'bg-indigo-tint text-primary',
  },
  {
    title: 'Pure & Authentic Sourcing',
    description:
      'Temple-grade camphor, unpolished dals, and classical herbs.',
    icon: Leaf,
    iconBgClass: 'bg-puja-tint text-puja-accent',
  },
  {
    title: 'Free Delivery ₹499+',
    description:
      'Transparent flat ₹49 shipping under ₹499 with live tracking.',
    icon: Truck,
    iconBgClass: 'bg-kirana-tint text-kirana-accent',
  },
  {
    title: 'Secure Razorpay & COD',
    description:
      'Server-verified UPI, Card & Netbanking alongside Cash on Delivery.',
    icon: Lock,
    iconBgClass: 'bg-ayurveda-tint text-ayurveda-accent',
  },
];

const HERO_FLOAT_CLASSES = [
  'animate-float-1',
  'animate-float-2 mt-4 sm:mt-6',
  'animate-float-3',
] as const;

export default async function StorefrontHomePage() {
  const [featuredProducts, newArrivals, allProducts, categoryTree] =
    await Promise.all([
      listFeaturedPublicProducts(),
      listNewArrivalPublicProducts(4),
      listAllActivePublicProducts(),
      listActiveCategoryTree(),
    ]);

  const categoriesToRender: StoreCategory[] = categoryTree.map((cat) => {
    const known = STORE_CATEGORIES.find((c) => c.slug === cat.slug);
    return {
      id: cat.id,
      slug: (known?.slug ?? 'puja-items') as StoreCategory['slug'],
      name: cat.name,
      shortLabel: known?.shortLabel ?? cat.name,
      description: cat.description ?? known?.description ?? '',
      imageUrl:
        cat.imageUrl ?? known?.imageUrl ?? '/images/categories/puja-items.svg',
      accentKey: known?.accentKey ?? 'puja',
      subcategories: cat.children.map((child) => ({
        slug: child.slug,
        name: child.name,
      })),
    };
  });

  // Curated store picks (in-stock active items, avoiding repeating identical slice when catalog expands)
  const featuredIds = new Set(featuredProducts.map((p) => p.id));
  const curatedRemainder = allProducts.filter((p) => !featuredIds.has(p.id));
  const bestValuePicks = (
    curatedRemainder.length >= 2 ? curatedRemainder : allProducts
  ).slice(0, 4);

  return (
    <div className="pb-12">
      {/* Bright Colorful 3D Hero Section */}
      <section className="relative overflow-hidden border-b border-border/50 bg-gradient-to-br from-marigold-tint via-card to-indigo-tint">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-12 lg:px-8">
          <div className="animate-enter flex flex-col items-start gap-4 lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-saffron-glow/60 bg-card px-3.5 py-1.5 text-xs font-semibold text-secondary-accent shadow-xs">
              <Sparkles className="size-3.5 text-saffron-glow" />
              <span>{STORE_THEME.storeOrigin}</span>
            </span>

            <h1 className="font-serif text-4xl font-bold tracking-tight text-foreground text-balance sm:text-5xl sm:leading-[1.12]">
              Pure Puja, Wholesome Kirana &amp; Ayurvedic Essentials
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted-foreground text-pretty sm:text-lg">
              {STORE_THEME.tagline}. Shop pure Bhimseni camphor, farm-sourced
              kitchen staples, and classical herbal formulations packed fresh in
              our trusted Indian household store.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Button
                size="lg"
                asChild
                className="h-12 rounded-full bg-primary px-7 font-semibold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5 hover:bg-primary-container hover:shadow-xl"
              >
                <Link href="/products">
                  <span>Shop All Products</span>
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="h-12 rounded-full border-border bg-card px-6 font-semibold text-primary shadow-sm transition-all hover:-translate-y-0.5 hover:border-saffron-glow hover:bg-marigold-tint hover:text-secondary-accent"
              >
                <Link href="/categories/puja-items">Explore Puja Items</Link>
              </Button>
            </div>
          </div>

          {/* 3D Floating Department Showcase */}
          <div className="card-3d-scene grid grid-cols-3 gap-2 sm:gap-4 lg:col-span-6">
            {categoriesToRender.slice(0, 3).map((cat, idx) => {
              const accent = STORE_THEME.categoryAccents[cat.accentKey];
              const floatClass = HERO_FLOAT_CLASSES[idx] ?? 'animate-float-1';

              return (
                <Link
                  key={cat.id}
                  href={`/categories/${cat.slug}`}
                  className={cn(
                    'card-3d group block rounded-xl border bg-card p-2 shadow-xl transition-shadow hover:shadow-2xl sm:p-3',
                    accent.borderClass,
                    floatClass,
                  )}
                >
                  <div
                    className={cn(
                      'relative mb-2 aspect-square overflow-hidden rounded-lg sm:mb-2.5',
                      accent.tintBgClass,
                    )}
                  >
                    <Image
                      src={cat.imageUrl}
                      alt={cat.name}
                      fill
                      priority
                      sizes="(max-width: 1024px) 33vw, 18vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="card-3d-pop">
                    <span
                      className={cn(
                        'inline-block rounded-full px-1.5 py-0.5 text-[9px] font-semibold sm:px-2.5 sm:text-[11px]',
                        accent.badgeClass,
                      )}
                    >
                      {cat.shortLabel}
                    </span>
                    <p className="mt-1 line-clamp-1 text-[11px] font-semibold text-foreground sm:text-sm">
                      {cat.name}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Colorful Value Pillars Strip */}
      <section
        aria-label="Store quality and payment guarantees"
        className="border-b border-border/50 bg-card"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-6 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {trustIndicators.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="flex items-start gap-3">
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-xl',
                    item.iconBgClass,
                  )}
                >
                  <Icon className="size-5" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    {item.title}
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Shop by Department (3D Interactive Cards) */}
      <section
        id="categories"
        className="mx-auto max-w-7xl space-y-6 px-4 pt-12 sm:px-6 lg:px-8"
      >
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-3xl font-bold text-foreground sm:text-4xl">
              Shop by Department
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Three dedicated departments for daily rituals, kitchen pantry, and
              holistic wellness.
            </p>
          </div>
          <Link
            href="/products"
            className="hidden shrink-0 text-sm font-semibold text-primary hover:underline sm:inline-flex sm:items-center sm:gap-1"
          >
            View all
            <ArrowRight className="size-4" />
          </Link>
        </div>

        <div className="card-3d-scene grid items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {categoriesToRender.map((category) => (
            <CategoryCard key={category.id} category={category} />
          ))}
        </div>
      </section>

      {/* Featured Essentials */}
      <section className="mx-auto max-w-7xl space-y-6 px-4 pt-14 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-3xl font-bold text-foreground sm:text-4xl">
              Featured Essentials
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Signature household staples across Puja, Kirana, and Ayurvedic
              collections.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            asChild
            className="rounded-full border-border bg-card px-4 font-semibold text-primary hover:bg-indigo-tint hover:text-primary"
          >
            <Link href="/products">Browse All</Link>
          </Button>
        </div>

        <ProductGrid products={featuredProducts.slice(0, 12)} columns={4} />
      </section>

      {/* Vibrant Dual Promo Banners */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 lg:px-8">
        <div className="card-3d-scene grid gap-6 lg:grid-cols-2">
          <TiltCard className="rounded-xl">
            <div className="flex h-full flex-col justify-between gap-6 rounded-xl bg-gradient-to-br from-primary to-tertiary-container p-6 text-primary-foreground shadow-lg sm:p-8">
              <div className="space-y-2">
                <span className="inline-block text-xs font-semibold uppercase tracking-wider text-marigold-tint">
                  Complimentary Shipping
                </span>
                <h2 className="font-serif text-2xl font-bold text-balance sm:text-3xl">
                  Free Delivery on Orders ₹499 &amp; Above
                </h2>
                <p className="max-w-md text-sm text-primary-foreground/90">
                  Stock up on monthly Kirana pulses, pure camphor, and classical
                  herbal powders in one consolidated delivery.
                </p>
              </div>
              <div>
                <Button
                  asChild
                  className="h-11 rounded-full bg-saffron-glow px-5 font-semibold text-foreground shadow-md transition-transform hover:-translate-y-0.5 hover:bg-turmeric-gold"
                >
                  <Link href="/products?inStock=1">
                    <span>Shop In-Stock Items</span>
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </TiltCard>

          <TiltCard className="rounded-xl">
            <div className="flex h-full flex-col justify-between gap-6 rounded-xl border border-saffron-glow/40 bg-gradient-to-br from-marigold-tint to-lotus-tint p-6 text-foreground shadow-lg sm:p-8">
              <div className="space-y-2">
                <span className="inline-block text-xs font-semibold uppercase tracking-wider text-secondary-accent">
                  Festive &amp; Daily Rituals
                </span>
                <h2 className="font-serif text-2xl font-bold text-balance sm:text-3xl">
                  Authentic Puja &amp; Ayurvedic Formulations
                </h2>
                <p className="max-w-md text-sm text-muted-foreground">
                  Every pack displays transparent net weights, HSN/GST
                  breakdown, and live stock availability before you order.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  asChild
                  className="h-11 rounded-full bg-primary px-5 font-semibold text-primary-foreground shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-primary-container"
                >
                  <Link href="/categories/ayurvedic-general-items">
                    Explore Ayurveda
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  asChild
                  className="h-11 rounded-full border-border bg-card px-5 font-semibold text-foreground hover:border-primary hover:bg-card"
                >
                  <Link href="/categories/kirana-items">Explore Kirana</Link>
                </Button>
              </div>
            </div>
          </TiltCard>
        </div>
      </section>

      {/* Popular Store Picks (real active catalog items) */}
      {bestValuePicks.length > 0 && (
        <section className="mx-auto max-w-7xl space-y-6 px-4 pt-14 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                <Award className="size-3.5" />
                <span>Household Staples</span>
              </div>
              <h2 className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">
                Popular Store Picks
              </h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              asChild
              className="rounded-full text-primary hover:bg-indigo-tint"
            >
              <Link href="/products?sort=featured">
                See More <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          <ProductGrid products={bestValuePicks} columns={4} />
        </section>
      )}

      {/* New Arrivals */}
      {newArrivals.length > 0 && (
        <section className="mx-auto max-w-7xl space-y-6 px-4 pt-14 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-secondary-accent">
                <Clock className="size-3.5" />
                <span>Recently Added</span>
              </div>
              <h2 className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">
                New Arrivals
              </h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              asChild
              className="rounded-full text-primary hover:bg-indigo-tint"
            >
              <Link href="/products?sort=newest">
                View Newest <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          <ProductGrid products={newArrivals} columns={4} />
        </section>
      )}

      {/* Store Updates / Newsletter Section */}
      <NewsletterSection />
    </div>
  );
}
