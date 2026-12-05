# 01 — System Architecture & Technical Design

---

## 1. Architectural Style: Modular Monolith

Thuljaiah Stores is structured as a **single Next.js (App Router) modular monolith** deployed on Vercel, backed by Supabase (PostgreSQL, Auth, Storage) and external integrations (Razorpay, Resend).

### Core Architectural Principles
1. **Strict Separation of Concerns:**
   - `src/app/` contains routing, layouts, loading/error boundaries, Server Actions entrypoints, and Route Handlers — **never raw SQL or complex business rules**.
   - `src/modules/<domain>/` encapsulates domain logic (`service.ts`, `repository.ts`, `schema.ts`, `types.ts`).
   - `src/components/` holds pure UI primitives (`ui/` from shadcn/ui) and shared domain-agnostic components.
2. **Server-First Rendering:**
   - Use **React Server Components (RSC)** by default for pages, catalogue listings, product details, order history, and admin tables.
   - Use **Client Components (`'use client'`)** strictly for interactive leaves (cart drawer controls, variant selectors, filter drawers, checkout Razorpay trigger, admin forms).
3. **Mutations & Webhooks Boundary:**
   - **Server Actions** handle authenticated UI mutations (cart edits, address CRUD, checkout initiation, admin product/category/inventory/order updates). Every Server Action validates input with Zod, authenticates the user via `supabase.auth.getUser()`, and delegates to a module service.
   - **Route Handlers (`src/app/api/...`)** handle external callbacks and stateless HTTP endpoints: Razorpay webhook receiver, scheduled reservation-expiry cleanup (Vercel Cron), and health checks.
4. **Zero Trust on Client Data:**
   - Prices, GST, discounts, shipping fees, and stock availability are always resolved server-side from PostgreSQL. Client payloads pass IDs and quantities only.

---

## 2. Domain Modules

The codebase is partitioned into 11 cohesive domain modules matching the platform boundaries:

| Module | Responsibility | Primary Consumers |
| :--- | :--- | :--- |
| `auth` | Sign-up, sign-in, password reset, session retrieval, role resolution (`customer`/`admin`), profile bootstrap | Storefront header, Checkout gate, Admin layout guard |
| `catalogue` | Product browsing, search, category/attribute filtering, sorting, product detail queries, variant resolution | Storefront pages, Admin product CRUD |
| `categories` | Hierarchical category tree (`Puja`, `Kirana`, `Ayurvedic`, subcategories), slug resolution, active/sort management | Navigation, Storefront filters, Admin category manager |
| `inventory` | Stock quantities, reserved quantities, low-stock thresholds, atomic stock reservation/release, movement ledger | Cart/Checkout validation, Admin inventory & adjustments |
| `cart` | Guest cart token management, authenticated cart CRUD, guest-to-user cart merge, live price/stock hydration | Cart drawer, `/cart`, Checkout preflight |
| `checkout` | Address validation, coupon validation, flat-rate shipping & threshold calculation, order creation & stock reservation | `/checkout` |
| `orders` | Order numbering, status transitions, historical snapshots, order status history, customer order history, admin fulfillment | `/account/orders`, `/admin/orders` |
| `payments` | Razorpay order creation, client signature verification, webhook idempotency & verification, COD confirmation, refund initiation | Checkout flow, `/api/webhooks/razorpay`, Admin refunds |
| `notifications` | Resend transactional email dispatch, email templates, failure logging & retry safety | Order placed, Payment captured, Status updated, Refunds |
| `storefront` | Storefront home curation, store settings (shipping fee, free-shipping threshold, COD limits), SEO metadata & sitemaps | `/`, `/products`, `/categories/[slug]` |
| `admin` | Dashboard KPIs (daily orders, revenue, low stock), audit log viewer, coupon management, store settings management | `/admin/*` |

---

## 3. Proposed Repository & Folder Structure

```text
thuljaiah-stores/
├── .env.example
├── next.config.ts
├── package.json
├── tsconfig.json
├── project-docs/                  # Source-of-truth architecture & planning docs
├── supabase/
│   ├── config.toml
│   ├── migrations/                # Versioned SQL migrations (tables, RPCs, RLS, indexes)
│   └── seed.sql                   # Initial categories (Puja, Kirana, Ayurvedic) & store settings
├── src/
│   ├── app/
│   │   ├── (storefront)/          # Public & customer-facing layout (Header, CartDrawer, Footer)
│   │   │   ├── page.tsx           # Home page (featured categories & products)
│   │   │   ├── products/
│   │   │   │   ├── page.tsx       # Search, filter & paginated catalogue
│   │   │   │   └── [slug]/page.tsx
│   │   │   ├── categories/[slug]/page.tsx
│   │   │   ├── cart/page.tsx
│   │   │   ├── checkout/page.tsx  # Protected: redirects to /login?next=/checkout if anon
│   │   │   └── account/
│   │   │       ├── page.tsx       # Profile overview
│   │   │       ├── addresses/page.tsx
│   │   │       └── orders/
│   │   │           ├── page.tsx
│   │   │           └── [id]/page.tsx
│   │   ├── (auth)/                # Auth layout
│   │   │   ├── login/page.tsx
│   │   │   ├── register/page.tsx
│   │   │   ├── forgot-password/page.tsx
│   │   │   └── reset-password/page.tsx
│   │   ├── admin/                 # Protected admin layout (server-verified admin role)
│   │   │   ├── page.tsx           # KPI overview & recent orders
│   │   │   ├── categories/page.tsx
│   │   │   ├── products/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── new/page.tsx
│   │   │   │   └── [id]/page.tsx
│   │   │   ├── inventory/page.tsx
│   │   │   ├── orders/
│   │   │   │   ├── page.tsx
│   │   │   │   └── [id]/page.tsx
│   │   │   ├── coupons/page.tsx
│   │   │   ├── settings/page.tsx
│   │   │   └── audit-logs/page.tsx
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── webhooks/razorpay/route.ts
│   │       └── cron/release-reservations/route.ts
│   ├── components/
│   │   ├── ui/                    # shadcn/ui primitives
│   │   ├── layout/                # Navbar, Footer, AdminSidebar, Breadcrumbs
│   │   └── shared/                # PriceDisplay (paise -> ₹), Pagination, EmptyState
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts          # Browser client (anon key only)
│   │   │   ├── server.ts          # SSR cookie client (@supabase/ssr)
│   │   │   ├── admin.ts           # Service-role client (strictly 'server-only')
│   │   │   └── middleware.ts      # Session refresh helper
│   │   ├── money.ts               # Integer paise arithmetic & INR formatting
│   │   ├── rate-limit.ts          # Rate-limiting adapter (Upstash / DB fallback)
│   │   ├── env.ts                 # Zod-validated environment config
│   │   └── errors.ts              # Typed application errors
│   └── modules/
│       ├── auth/
│       ├── categories/
│       ├── catalogue/
│       ├── inventory/
│       ├── cart/
│       ├── checkout/
│       ├── orders/
│       ├── payments/
│       ├── notifications/
│       └── admin/
├── tests/
│   ├── unit/                      # Money, GST, coupon, cart merge, state machine tests
│   ├── integration/               # DB RPCs, RLS, checkout concurrency tests
│   └── e2e/                       # Playwright storefront & admin critical paths
```

### Internal Module Layout Convention
Every domain folder inside `src/modules/<domain>/` follows a uniform pattern:
- `types.ts` — Domain DTOs and enums (derived from DB types, decoupled from UI).
- `schema.ts` — Zod validation schemas for inputs.
- `repository.ts` — Typed Supabase queries and RPC invocations.
- `service.ts` — Business rules, orchestration, authorization checks, and cache invalidation triggers.
- `actions.ts` — Next.js `'use server'` actions that parse inputs with Zod, check session/role, call `service.ts`, and return structured `{ success, data, error }` results.

---

## 4. Supabase SSR & Client Architecture

Using the official `@supabase/ssr` package:
1. **Middleware (`src/middleware.ts`):**
   - Refreshes the Supabase auth session cookie on requests so Server Components always receive fresh tokens.
   - Optimistically guards `/admin/*` and `/account/*`, `/checkout` routes against unauthenticated sessions (note: middleware redirects are UX convenience only — every Server Component, Server Action, and PostgreSQL RLS policy independently enforces authorization).
2. **Server Client (`src/lib/supabase/server.ts`):**
   - Uses `createServerClient` with `cookies()` from `next/headers` and the **anon key**. All user-scoped reads/writes pass through RLS.
   - Always calls `supabase.auth.getUser()` (never trusting `getSession()` alone on the server, as `getUser()` validates the JWT with Supabase Auth).
3. **Browser Client (`src/lib/supabase/client.ts`):**
   - Uses `createBrowserClient` with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Used sparingly (e.g., auth state listener or password reset exchange).
4. **Admin / Service-Role Client (`src/lib/supabase/admin.ts`):**
   - Imports `'server-only'` at line 1 so any accidental import into a Client Component fails the build immediately.
   - Used **only** in trusted server contexts that genuinely have no user JWT or require atomic privileged operations:
     - Razorpay webhook handler (`/api/webhooks/razorpay`)
     - Cron reservation release (`/api/cron/release-reservations`)
     - Audit log / webhook event inserts where direct client/authenticated inserts are forbidden by RLS
     - Calling privileged `SECURITY DEFINER` RPCs where needed.

---

## 5. Performance & Caching Strategy (< 3s Target)

To meet the **< 3 second page load target** and optimize Core Web Vitals (LCP, INP, CLS) at 100–1,000 orders/day:

1. **Public Catalogue Caching & On-Demand Revalidation:**
   - Public storefront queries (active categories, featured products, product detail pages, store settings) use Next.js `unstable_cache` / fetch cache tags (`categories`, `products`, `product:${slug}`, `store-settings`) with reasonable fallback TTLs (e.g. `revalidate: 300`).
   - Admin mutations in `categories`, `catalogue`, `inventory`, or `settings` immediately call `revalidateTag(...)` and `revalidatePath(...)` so storefront updates propagate within seconds without stale pricing or out-of-stock mismatches.
   - **Important:** Live stock check at cart/checkout always bypasses cache and reads directly from PostgreSQL.
2. **Avoiding N+1 Queries:**
   - Product lists fetch product + primary image + default/min variant price + aggregate stock status in a single relational Supabase/PostgREST query or dedicated SQL view/RPC.
   - Order detail views fetch `orders` joined with `order_items`, `payments`, `refunds`, and `order_status_history` in one query.
3. **Pagination:**
   - Storefront `/products` and `/categories/[slug]` use paginated queries (`page`, `pageSize` capped at 24–48 items) with `count: 'exact'` or `'planned'` and indexed sort keys (`created_at`, `min_price_paise`, `is_featured`).
   - Admin tables use server-side pagination (25–50 rows/page) and debounced search.
4. **Media & Bundle Optimization:**
   - All product and category images are stored in **Supabase Storage** (`product-images` public bucket, WebP/AVIF preferred) and rendered exclusively via **`next/image`** with explicit `width`/`height` or `aspect-square` containers to eliminate CLS.
   - Zero heavy client-side state libraries; cart badge/drawer state uses lightweight React context hydrated from server-fetched initial cart data.
   - Razorpay Checkout script (`checkout.razorpay.com/v1/checkout.js`) is loaded lazily only on `/checkout`.
5. **Monitoring:**
   - **Lighthouse CI** checks on PRs targeting LCP < 2.5s, CLS < 0.1, INP < 200ms.
   - **Vercel Speed Insights & Web Analytics** enabled for Real User Monitoring (RUM).

---

## 6. Environment Variables Specification (`.env.example`)

All environment variables will be validated at startup/runtime via Zod in `src/lib/env.ts`:

| Variable | Scope | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Public | Canonical site URL (e.g., `https://thuljaiahstores.in`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase anonymous public key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-Only** | Supabase service-role key (never prefixed with `NEXT_PUBLIC_`) |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Public | Razorpay public Key ID for Checkout widget |
| `RAZORPAY_KEY_SECRET` | **Server-Only** | Razorpay API secret for order creation, signature check & refunds |
| `RAZORPAY_WEBHOOK_SECRET` | **Server-Only** | Razorpay webhook signing secret (`X-Razorpay-Signature`) |
| `RESEND_API_KEY` | **Server-Only** | Resend API key for transactional emails |
| `EMAIL_FROM` | Server-Only | Verified sender address (e.g., `Thuljaiah Stores <orders@thuljaiahstores.in>`) |
| `CRON_SECRET` | **Server-Only** | Bearer secret authorizing `/api/cron/release-reservations` |
| `UPSTASH_REDIS_REST_URL` | Server-Only | Optional/Recommended Redis endpoint for distributed rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | Server-Only | Optional/Recommended Redis token for distributed rate limiting |
| `GUEST_CART_COOKIE_SECRET` | **Server-Only** | HMAC secret for signing guest cart token cookies |
