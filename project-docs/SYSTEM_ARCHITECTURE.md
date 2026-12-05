# System Architecture — Thuljaiah Stores

> **Platform:** Single-vendor responsive e-commerce web application (Puja, Kirana, and Ayurvedic General Items)  
> **Target Scale:** 100–1,000 orders/day (~0.01–0.05 avg orders/sec, with festival/sale peak headroom)  
> **Performance Target:** Page load < 3 seconds (LCP < 2.5s, CLS < 0.1, INP < 200ms)  
> **Architectural Style:** Modular Monolith (Next.js App Router + Supabase Managed Backend) — zero microservices, zero unnecessary infrastructure.

---

## 1. High-Level System Architecture

Thuljaiah Stores runs as a **single Next.js App Router modular monolith** hosted on Vercel, backed by **Supabase** (PostgreSQL, Auth, Storage, RLS) and two focused SaaS integrations: **Razorpay** (payments and refunds) and **Resend** (transactional email). An optional **Upstash Redis** instance (with in-memory fallback in local development) provides distributed sliding-window rate limiting across serverless invocations.

At 100–1,000 orders/day, a single well-indexed PostgreSQL database with atomic row-level locking (`SELECT ... FOR UPDATE`) and Next.js server-side caching handles all traffic comfortably without message brokers, read replicas, or separate backend services.

```mermaid
flowchart TB
    User["Customer or Admin Browser"] -->|"HTTPS / TLS"| Edge["Vercel Edge Network and CDN"]
    Edge -->|"SSR, RSC, Server Actions, API Routes"| NextApp["Next.js App Router Monolith"]
    Edge -->|"Optimized Images via next/image"| ImgOpt["Vercel Image Optimizer"]

    subgraph AppCore ["Next.js Modular Monolith"]
        Middleware["Supabase SSR Middleware"]
        StorefrontUI["Storefront and Account UI"]
        AdminUI["Admin Dashboard UI"]
        DomainModules["11 Domain Modules - Service and Repository Layers"]
        RouteHandlers["Route Handlers - Webhooks, Cron, Health"]
    end

    NextApp --> Middleware
    Middleware --> StorefrontUI
    Middleware --> AdminUI
    StorefrontUI --> DomainModules
    AdminUI --> DomainModules
    RouteHandlers --> DomainModules

    DomainModules -->|"Anon Key + User JWT via @supabase/ssr"| SupaAuth["Supabase Auth"]
    DomainModules -->|"User-Scoped Queries and ACID RPCs"| SupaDB["Supabase PostgreSQL with RLS"]
    RouteHandlers -->|"Service-Role Key - Server Only"| SupaDB
    DomainModules -->|"Image Upload and Signed or Public URLs"| SupaStorage["Supabase Storage CDN"]
    ImgOpt -->|"Fetches Source Assets"| SupaStorage

    DomainModules -->|"Order Creation and Refunds"| Razorpay["Razorpay API"]
    Razorpay -->|"HTTPS Webhook - HMAC-SHA256"| RouteHandlers
    User -->|"Checkout Modal"| Razorpay

    DomainModules -->|"Order and Status Emails"| Resend["Resend Email API"]
    DomainModules -->|"Rate Limit Checks"| RateLimiter["Upstash Redis Rate Limiter"]
    Cron["Vercel Cron - Every 5 Mins"] -->|"Bearer CRON_SECRET"| RouteHandlers
```

### Major Component Responsibilities

| Component | Primary Responsibility |
| :--- | :--- |
| **Vercel Edge Network & CDN** | Terminates TLS, serves cached static assets and RSC payloads close to users, enforces security headers, and routes dynamic requests to serverless Next.js compute. |
| **Next.js App Router Monolith** | Renders Server Components, serves Storefront and Admin UIs, executes Server Actions for UI mutations, and exposes Route Handlers for external webhooks and cron jobs. |
| **Supabase SSR Middleware** | Refreshes auth session cookies on incoming requests and performs optimistic redirects for protected routes (`/checkout`, `/account/*`, `/admin/*`). |
| **Domain Modules (`src/modules/*`)** | Encapsulate all business rules, Zod validation, authorization checks, paise-level pricing calculations, cache invalidation, and repository/RPC orchestration. |
| **Supabase Auth** | Issues and validates email/password sessions, manages password reset tokens, and stores canonical user identities in `auth.users`. |
| **Supabase PostgreSQL + RLS** | Source of truth for catalogue, inventory, carts, orders, snapshots, payments, refunds, coupons, and audit logs. Enforces row-level isolation and executes ACID checkout/inventory RPCs. |
| **Supabase Storage** | Stores product and category images in public read / admin-only write buckets backed by CDN delivery. |
| **Razorpay** | Processes UPI, card, netbanking, and wallet payments via Checkout JS, handles refund execution, and emits signed payment/refund webhook events. |
| **Resend** | Sends transactional order confirmation, shipping, delivery, cancellation, and refund emails, plus branded auth SMTP emails. |
| **Upstash Redis (Rate Limiter)** | Enforces sliding-window request limits on auth, coupon checks, and checkout initiation across stateless Vercel function instances. |
| **Vercel Cron** | Triggers `/api/cron/release-reservations` every 5 minutes to expire unpaid Razorpay holds older than 15 minutes and release reserved stock. |

---

## 2. Frontend Architecture

The frontend uses **Next.js App Router** with a **Server-Component-first** rendering model to minimize browser JavaScript and keep initial page loads under 3 seconds.

### 2.1 Rendering & Component Strategy
- **React Server Components (Default):** Layouts, home page, category listings, paginated `/products`, `/products/[slug]` detail pages, `/account/orders`, and `/admin/*` views render on the server. They fetch data directly through domain services without client-side waterfalls.
- **Client Components (`'use client'`) at Interactive Leaves Only:** Interactive controls are isolated into small leaf components:
  - Header search bar & mobile navigation drawer
  - Cart drawer & quantity stepper controls
  - Product gallery thumbnail switcher & variant selector
  - Checkout address picker, payment method toggle (Razorpay vs. COD), and lazy Razorpay Checkout modal launcher
  - Admin forms (built with **React Hook Form** + **Zod** resolvers)
- **UI Design System:** Built on **Tailwind CSS** and **shadcn/ui** primitives (`src/components/ui/`) plus domain-agnostic shared components (`PriceDisplay` converting integer paise to `₹`, `Pagination`, `EmptyState`, `StatusBadge`).
- **Responsive Design:** Mobile-first breakpoints (`sm`, `md`, `lg`, `xl`) ensuring seamless browsing on budget Android smartphones (a critical requirement for Indian Kirana/Puja shoppers) as well as desktop admin workflows.

### 2.2 Client State & Script Hygiene
- **No heavy client state library (no Redux/Zustand):** Cart state is hydrated on the server in `(storefront)/layout.tsx` and passed to a lightweight React Context provider solely for optimistic badge count and drawer open/close UX, synchronized via Server Actions.
- **On-Demand Third-Party Scripts:** `https://checkout.razorpay.com/v1/checkout.js` is dynamically loaded only inside the `/checkout` payment component, keeping all storefront browsing pages free of payment SDK overhead.

---

## 3. Backend Architecture

The backend lives inside the same Next.js project under `src/modules/` and `src/lib/`, enforcing strict separation between HTTP/UI transport and business logic.

### 3.1 Layered Module Pattern
Each of the 11 domain modules (`auth`, `categories`, `catalogue`, `inventory`, `cart`, `checkout`, `orders`, `payments`, `notifications`, `storefront`, `admin`) follows a consistent internal structure:

```text
src/modules/<domain>/
├── types.ts       # Domain DTOs, enums, and state transition types
├── schema.ts      # Zod input/output schemas shared with forms & actions
├── repository.ts  # Supabase PostgREST queries and PostgreSQL RPC calls
├── service.ts     # Business rules, paise math, auth/role guards, revalidation
└── actions.ts     # 'use server' entrypoints (parse Zod -> check auth -> call service)
```

### 3.2 Module Responsibilities

| Module | Core Responsibilities |
| :--- | :--- |
| **`auth`** | Email/password sign-in, sign-up, sign-out, password reset, `requireAuth()` / `requireAdmin()` guards, profile & address management. |
| **`categories`** | Hierarchical tree for Puja, Kirana, and Ayurvedic categories, slug lookup, active toggling, and category image management. |
| **`catalogue`** | Product & variant CRUD, HSN/GST metadata, full-text search (`search_vector`), filtering, sorting, pagination, and primary image resolution. |
| **`inventory`** | Real-time `stock_qty` / `reserved_qty` / `available_qty` queries, admin stock adjustments, low-stock threshold alerts, and `inventory_movements` ledger. |
| **`cart`** | Signed `ts_guest_cart` cookie lifecycle, guest and user cart CRUD, live stock capping, coupon attachment, and atomic guest-to-user cart merge. |
| **`checkout`** | Server-side calculation of subtotal, coupon discount, flat shipping vs. free-shipping threshold, COD eligibility, and invocation of `create_checkout_order` RPC. |
| **`orders`** | Order number generation, immutable `order_items` and `shipping_address_snapshot` reads, allowed status transition enforcement, `order_status_history` tracking, and cancellation. |
| **`payments`** | Razorpay Orders API integration, HMAC-SHA256 signature verification, webhook event deduplication (`payment_webhook_events`), COD payment collection marking, and Razorpay refunds. |
| **`notifications`** | Non-throwing Resend email dispatcher and React/HTML email templates for order, shipping, delivery, cancellation, and refund notifications. |
| **`storefront`** | Curated homepage sections, `store_settings` retrieval, SEO metadata, and dynamic sitemap generation. |
| **`admin`** | KPI aggregations (daily order volume, revenue in paise, low-stock count), coupon lifecycle management, store settings updates, and `audit_logs` querying. |

### 3.3 Core Shared Libraries (`src/lib/`)
- **`money.ts`:** Pure integer-paise arithmetic (`multiplyPaise`, `extractIncludedGstPaise`, `computePercentageDiscountPaise`, `formatInr`). Guarantees zero floating-point rounding drift.
- **`env.ts`:** Zod schema validating required public and server-only environment variables at startup.
- **`errors.ts`:** Typed error classes (`AppError`, `ValidationError`, `UnauthorizedError`, `ForbiddenError`, `InsufficientStockError`, `ConflictError`) mapped cleanly to UI responses.
- **`rate-limit.ts`:** Sliding-window rate limiter backed by Upstash Redis in preview/production and an in-memory store for local development.

---

## 4. Supabase Integration Architecture

Thuljaiah Stores uses the official **`@supabase/ssr`** integration with strict separation of privileges across four client wrappers in `src/lib/supabase/`:

| Wrapper | Key Used | Execution Context | Purpose & Security Boundary |
| :--- | :--- | :--- | :--- |
| **`client.ts`** | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser Client Components | Minimal auth event listeners (`onAuthStateChange`) and password recovery token exchange. All DB access subject to RLS. |
| **`server.ts`** | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Server Components & Server Actions | Reads/writes HTTP-only auth cookies via `next/headers`. Always calls `supabase.auth.getUser()` to verify JWT authenticity with Supabase Auth before trusting identity. |
| **`middleware.ts`** | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Next.js Edge Middleware | Refreshes expiring Supabase auth tokens on every navigation and forwards updated cookies to both the response and downstream Server Components. |
| **`admin.ts`** | `SUPABASE_SERVICE_ROLE_KEY` | Server-Only (`import 'server-only'`) | Bypasses RLS strictly for trusted backend-only operations: guest cart CRUD via verified HMAC cookie, Razorpay webhooks, cron reservation cleanup, and `audit_logs` writes. Never imported in client code. |

### Database-Level Security & RPC Boundary
- **Row Level Security (RLS):** Enabled on all 20 public tables. Customer ownership (`auth.uid() = user_id`) and admin access (`public.is_admin()`) are enforced at the PostgreSQL row level.
- **Transactional RPCs (`SECURITY DEFINER SET search_path = public, pg_temp`):** Multi-table atomic operations (`create_checkout_order`, `confirm_razorpay_payment`, `release_expired_reservations`, `cancel_order`, `merge_guest_cart`) run inside single PostgreSQL transactions using `SELECT ... FOR UPDATE` row locks ordered by `variant_id ASC` to prevent deadlocks and overselling.

---

## 5. Authentication and Authorization Flow

Authentication uses **Supabase Auth (Email & Password)**. Authorization separates **customer ownership** from **administrative privilege** via an isolated `user_roles` table that accepts zero client writes.

```mermaid
sequenceDiagram
    actor Visitor as Customer Browser
    participant MW as Next.js Middleware
    participant AuthUI as Login or Register Action
    participant SupaAuth as Supabase Auth
    participant CartSvc as Cart Service and RPC
    participant DB as PostgreSQL with RLS

    Visitor->>MW: Request /checkout with ts_guest_cart cookie
    MW->>SupaAuth: Validate session via cookies
    SupaAuth-->>MW: No authenticated user
    MW-->>Visitor: Redirect to /login?next=/checkout

    Visitor->>AuthUI: Submit email and password
    AuthUI->>AuthUI: Rate limit check and Zod validation
    AuthUI->>SupaAuth: signInWithPassword or signUp
    SupaAuth-->>AuthUI: Verified user + HTTP-only session cookies

    Note over AuthUI,DB: On signup DB trigger creates profile + user_roles customer

    AuthUI->>CartSvc: Verify ts_guest_cart HMAC signature
    alt Valid guest cart exists
        CartSvc->>DB: Atomic merge_guest_cart RPC - cap at available_qty
        DB-->>CartSvc: Merged user cart + clear guest cart
        CartSvc-->>AuthUI: Clear ts_guest_cart cookie
    end

    AuthUI-->>Visitor: Redirect to /checkout with verified session
```

### Multi-Layer Admin Authorization Guard
Admin operations are protected by four independent layers (defense in depth):
1. **Middleware:** Redirects unauthenticated visitors away from `/admin/*`.
2. **Admin Layout (`src/app/admin/layout.tsx`):** Server Component executes `requireAdmin()` (`supabase.auth.getUser()` + `user_roles` check for `role = 'admin'`). Non-admins receive `notFound()` or redirect to `/`.
3. **Every Admin Server Action:** Calls `await requireAdmin()` independently before mutating data.
4. **PostgreSQL RLS & RPCs:** All admin policies and privileged functions verify `public.is_admin()`.

---

## 6. Admin and Customer Route Architecture

Both experiences live in the same Next.js App Router codebase, cleanly separated by route groups and layouts so admin bundles, navigation chrome, and authorization checks never leak into the public storefront.

### 6.1 Route Group Layout Map

| Route Group / Path | Access Level | Layout & Rendering | Key Pages |
| :--- | :--- | :--- | :--- |
| **`(storefront)/*`** | Public (Guest + Customer) | Storefront Header, Category Nav, Cart Drawer, Footer | `/`, `/products`, `/products/[slug]`, `/categories/[slug]`, `/cart` |
| **`(storefront)/checkout`** | Authenticated Customer | Storefront Checkout Shell (focused header) | `/checkout` |
| **`(storefront)/account/*`** | Authenticated Customer | Customer Account Sidebar + Auth Guard | `/account`, `/account/addresses`, `/account/orders`, `/account/orders/[id]` |
| **`(auth)/*`** | Public (Redirects if logged in) | Minimal Centered Auth Card Layout | `/login`, `/register`, `/forgot-password`, `/reset-password` |
| **`/admin/*`** | Admin Only (`requireAdmin`) | Dedicated Admin Sidebar & Topbar (`noindex` meta) | `/admin`, `/admin/categories`, `/admin/products`, `/admin/products/new`, `/admin/products/[id]`, `/admin/inventory`, `/admin/orders`, `/admin/orders/[id]`, `/admin/coupons`, `/admin/settings`, `/admin/audit-logs` |
| **`/api/*`** | Signed / Secret / Public Health | Stateless Route Handlers | `/api/health`, `/api/webhooks/razorpay`, `/api/cron/release-reservations` |

### 6.2 Customer Order Flow

```mermaid
flowchart TD
    Browse["Browse Storefront - Puja, Kirana, Ayurvedic"] --> AddCart["Add Variant to Cart"]
    AddCart --> IsAuth{"Authenticated?"}
    IsAuth -- "No" --> GuestCart["Save in Guest Cart via Signed Cookie"]
    IsAuth -- "Yes" --> UserCart["Save in Customer Cart"]
    GuestCart --> CheckoutGate["Click Checkout -> Redirect to Login"]
    CheckoutGate --> Merge["Login + Atomic Guest Cart Merge"]
    UserCart --> Checkout["Load /checkout - Live Stock and Settings"]
    Merge --> Checkout

    Checkout --> SelectDetails["Select Address + Optional Coupon + Payment Method"]
    SelectDetails --> SubmitOrder["Submit Order with Idempotency Key"]
    SubmitOrder --> Method{"Payment Method?"}

    Method -- "COD" --> CodRPC["create_checkout_order - Deduct Stock"]
    CodRPC --> OrderConfirmed["Order Confirmed - cod_pending"]

    Method -- "Razorpay" --> RzpRPC["create_checkout_order - Reserve Stock 15m"]
    RzpRPC --> RzpModal["Pay via Razorpay Modal"]
    RzpModal --> RzpVerify["Verify Signature + Confirm Payment RPC"]
    RzpVerify --> OrderConfirmed

    OrderConfirmed --> Email["Send Order Confirmation Email via Resend"]
    Email --> Track["Customer Tracks or Cancels in /account/orders/id"]
```

### 6.3 Admin Management Flow

```mermaid
flowchart TD
    AdminLogin["Admin Sign-In"] --> AdminGuard["4-Layer Admin Guard Check"]
    AdminGuard --> Dashboard["/admin KPI Dashboard"]

    Dashboard --> CatProd["Manage Categories, Products, Variants and Images"]
    CatProd --> Revalidate["Trigger revalidateTag + Write audit_logs"]

    Dashboard --> InvMgmt["Adjust Inventory Stock and Thresholds"]
    InvMgmt --> InvLedger["Insert inventory_movements + Write audit_logs"]

    Dashboard --> OrderQueue["Review Orders Queue"]
    OrderQueue --> PackShip["Update Status: confirmed -> packed -> shipped -> delivered"]
    PackShip --> Tracking["Save Manual Carrier and Tracking Number + Email Customer"]
    OrderQueue --> CodCollect["Mark COD Payment Collected on Delivery"]
    OrderQueue --> RefundFlow["Initiate Full or Partial Razorpay Refund + Optional Restock"]

    Dashboard --> StoreConfig["Manage Coupons and Store Settings - Shipping, Free Threshold, COD"]
```

---

## 7. API and Server Action Responsibilities

Thuljaiah Stores uses **Server Actions** for all interactive UI mutations and **Route Handlers** strictly for external HTTP webhooks, scheduled cron jobs, and health checks.

### 7.1 Server Actions vs. Route Handlers Boundary

| Mechanism | When Used | Security & Validation Pattern |
| :--- | :--- | :--- |
| **Server Actions** (`src/modules/*/actions.ts`) | Cart edits, coupon apply, address CRUD, checkout placement, Razorpay client callback verification, customer order cancellation, and all Admin CRUD/order updates. | Built-in Next.js origin/CSRF protection -> Rate limit check -> Zod `safeParse` -> `requireAuth()` or `requireAdmin()` -> Domain Service -> Structured `{ success, data, error }` response. |
| **Route Handlers** (`src/app/api/*/route.ts`) | Machine-to-machine HTTP endpoints lacking browser session context or requiring raw request body access. | Explicit cryptographic/secret verification per endpoint before any database write. |

### 7.2 Route Handler Endpoints

1. **`POST /api/webhooks/razorpay`**
   - Reads raw text body (`req.text()`), verifies `X-Razorpay-Signature` via `HMAC-SHA256` and `crypto.timingSafeEqual`.
   - Inserts `x-razorpay-event-id` into `payment_webhook_events` (`ON CONFLICT DO NOTHING`) for strict idempotency.
   - Reconciles `payment.captured`, `payment.failed`, `refund.processed`, and `refund.failed` via `admin.ts` + PostgreSQL RPCs.
2. **`POST /api/cron/release-reservations`**
   - Verifies `Authorization: Bearer ${CRON_SECRET}`.
   - Calls `release_expired_reservations()` RPC to release `reserved_qty` on `pending_payment` orders past `reservation_expires_at` and mark them `expired`.
3. **`GET /api/health`**
   - Executes a lightweight `SELECT 1` readiness probe and returns `{ status: "ok" }` (`200`) or `{ status: "degraded" }` (`503`) with zero internal details.

---

## 8. Payment Integration Architecture

The payment subsystem supports **Razorpay** (UPI, Cards, Netbanking, Wallets) and **Cash on Delivery (COD)** using integer paise end-to-end and dual confirmation (synchronous client verify + asynchronous webhook reconciliation).

```mermaid
sequenceDiagram
    actor Customer as Customer Browser
    participant Checkout as Checkout Action and Service
    participant DB as PostgreSQL RPCs
    participant RzpAPI as Razorpay Orders and Refunds API
    participant Webhook as /api/webhooks/razorpay
    participant Email as Resend Email Service

    Customer->>Checkout: placeOrderAction with addressId, paymentMethod, idempotencyKey
    Checkout->>DB: create_checkout_order RPC

    alt Payment Method is COD
        DB-->>Checkout: Stock deducted, Order confirmed - cod_pending
        Checkout->>Email: Send COD order confirmation
        Checkout-->>Customer: Redirect to /account/orders/id
    else Payment Method is Razorpay
        DB-->>Checkout: Stock reserved for 15m, Order pending_payment
        Checkout->>RzpAPI: Create Razorpay Order for total_paise INR
        RzpAPI-->>Checkout: razorpay_order_id
        Checkout->>DB: Save razorpay_order_id on payments row
        Checkout-->>Customer: Return razorpay_order_id and public key

        Customer->>RzpAPI: Complete payment in Razorpay Modal
        RzpAPI-->>Customer: razorpay_payment_id and signature

        par Fast Client Verification
            Customer->>Checkout: verifyRazorpayPaymentAction
            Checkout->>Checkout: Verify HMAC-SHA256 signature and amount
            Checkout->>DB: confirm_razorpay_payment RPC - idempotent
        and Asynchronous Webhook Safety Net
            RzpAPI->>Webhook: POST payment.captured with X-Razorpay-Signature
            Webhook->>Webhook: Verify webhook HMAC + deduplicate event_id
            Webhook->>DB: confirm_razorpay_payment RPC - idempotent
        end

        DB-->>Checkout: Convert reserved_qty to stock deduction, Order confirmed - paid
        Checkout->>Email: Send prepaid order confirmation
        Checkout-->>Customer: Redirect to /account/orders/id
    end
```

### Key Payment Guarantees
- **Idempotent Confirmation:** Whichever arrives first—`verifyRazorpayPaymentAction` or `payment.captured` webhook—transitions the order via `confirm_razorpay_payment(...)` under a `FOR UPDATE` lock; the second call sees `payment_status = 'paid'` and exits cleanly without double-deducting inventory or sending duplicate emails.
- **Late-Webhook After Expiry Handling:** If a customer completes payment just after the 15-minute cron released the reservation (`status = 'expired'`), `confirm_razorpay_payment` checks physical `available_qty`. If available, it fulfills and confirms the order; if stock sold out in the meantime, it flags the payment for automatic refund/admin alert so money is never silently lost.
- **Refunds:** Admin triggers `initiateRefundAction`, which validates refundable balance (`captured - prior refunds`), calls Razorpay Refunds API, records a `refunds` row, optionally restocks returned items via `inventory_movements`, and updates status on `refund.processed` webhook.

---

## 9. Caching Strategy

To deliver **< 3s page loads** while preventing stale prices or overselling, caching is strictly partitioned between **public catalogue reads** and **live transactional state**:

| Data Category | Caching Strategy | Revalidation Mechanism |
| :--- | :--- | :--- |
| **Categories & Navigation Tree** | Next.js Data Cache (`unstable_cache`), tag `categories`, fallback TTL `300s` | `revalidateTag('categories')` on any admin category write |
| **Featured & Listed Products** | Next.js Data Cache, tags `products` and `category:${slug}`, fallback TTL `300s` | `revalidateTag('products')` on admin product/variant/price/image edit |
| **Product Detail Pages** | Cached per slug (`product:${slug}`), fallback TTL `300s` | `revalidateTag('product:' + slug)` on product/variant edit |
| **Store Settings (Shipping/COD)** | Cached singleton (`store-settings`), fallback TTL `300s` | `revalidateTag('store-settings')` on admin settings save |
| **Live Inventory / Cart / Checkout / Orders / Admin** | **Never cached (`no-store` / dynamic)** | Always queried live from PostgreSQL so stock counts, cart totals, and order states are 100% real-time |
| **Static Assets & Product Images** | Immutable CDN caching via Vercel Edge & Supabase Storage CDN | Content-hashed filenames (`next/image`) & UUID image paths |

---

## 10. Image Storage and Delivery Architecture

1. **Storage Buckets:** Two public-read Supabase Storage buckets: `product-images` and `category-images`.
2. **Upload & Security Flow:**
   - Only authenticated Admins (`public.is_admin()`) can upload or delete objects via Storage RLS policies.
   - Server Actions validate MIME type (`image/jpeg`, `image/png`, `image/webp`) and file size (<= 5 MB) before uploading to deterministic paths: `products/{productId}/{uuid}.{ext}`.
   - Metadata (`storage_path`, `url`, `alt_text`, `sort_order`, `is_primary`) is persisted in `product_images`.
3. **Delivery & Core Web Vitals Optimization:**
   - `next.config.ts` whitelists the Supabase Storage hostname under `images.remotePatterns`.
   - All storefront images render via `next/image` (auto-converting to WebP/AVIF, serving responsive `srcset` sizes, lazy-loading below-the-fold thumbnails, and setting `priority` on the hero/primary PDP image).
   - Fixed aspect-ratio containers (`aspect-square`) prevent Cumulative Layout Shift (CLS).
4. **Historical Order Safety:** When an admin deletes an image from `product_images`, the Storage object is removed only if not referenced or after ensuring `order_items.image_url` snapshots degrade gracefully to a placeholder if missing.

---

## 11. Error Handling

- **Typed Domain Errors (`src/lib/errors.ts`):** Services throw explicit error subclasses (`ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `InsufficientStockError`, `CouponError`, `PaymentError`) containing safe user-facing messages and internal diagnostic codes.
- **Server Action Result Envelope:** Server Actions never throw raw database errors to the client. They catch errors, map PostgreSQL constraint/RPC error codes (e.g., `INSUFFICIENT_STOCK`, `COUPON_EXPIRED`, `DUPLICATE_SKU`), and return `{ success: false, error: { code, message, fieldErrors? } }`.
- **UI Error Boundaries:**
  - `src/app/(storefront)/error.tsx` and `src/app/admin/error.tsx` provide graceful recovery UIs without exposing stack traces.
  - `not-found.tsx` handles invalid product/category slugs and unauthorized resource lookups cleanly.
- **Resilient Side Effects:** Email dispatch via Resend runs in a non-throwing `try/catch` wrapper after database commits so an email provider blip never rolls back a paid order; failures are logged for manual or automated retry.

---

## 12. Logging and Monitoring

Without adding heavy APM infrastructure, observability combines structured application logs, immutable database audit trails, and Vercel platform telemetry:

1. **Structured Server Logging:** Server Actions, Route Handlers, and RPC wrappers emit structured JSON logs (`timestamp`, `level`, `module`, `action`, `requestId`, `userId`, `orderId`, `durationMs`, `errorCode`) captured automatically by **Vercel Logs**. Sensitive fields (passwords, tokens, full Razorpay payloads, secrets) are redacted.
2. **Durable Database Audit Trails:**
   - **`audit_logs`:** Records all sensitive admin mutations (`product.update`, `inventory.adjust`, `order.status_change`, `refund.initiate`, `settings.update`) with actor ID, old/new JSON diffs, IP, and user agent.
   - **`inventory_movements`:** Immutable stock ledger explaining every unit change.
   - **`order_status_history`:** Full timestamped order progression timeline.
   - **`payment_webhook_events`:** Durable record of every Razorpay webhook received and processed.
3. **Real-User Monitoring (RUM) & Performance:**
   - **Vercel Speed Insights** and **Vercel Web Analytics** track live Core Web Vitals (`LCP`, `INP`, `CLS`, `TTFB`) across Indian mobile networks.
   - **Lighthouse CI** runs on pull requests to enforce the `< 3s` load budget before merge.
4. **Health & Alerting:** External uptime monitor polls `GET /api/health`; webhook failures and cron errors trigger Vercel log alerts.

---

## 13. Deployment Architecture

```mermaid
flowchart LR
    GitHub["GitHub Repository - App + supabase/migrations"] -->|"PR Checks: Lint, Typecheck, Vitest, Playwright"| CI["GitHub Actions CI"]
    CI -->|"Merge to main"| VercelBuild["Vercel Production Build"]
    CI -->|"Database Migrations"| SupaProd["Supabase Production - ap-south-1 Mumbai"]
    VercelBuild -->|"Deploy Serverless + Edge"| VercelProd["Vercel Production - bom1 Mumbai"]
    VercelProd <-->|"Pooled Connection / HTTPS"| SupaProd
    VercelProd <-->|"Payments and Webhooks"| RzpProd["Razorpay Live"]
    VercelProd -->|"Transactional Mail"| ResendProd["Resend Verified Domain"]
```

- **Co-Located Region Strategy:** Both **Vercel Functions (`bom1`)** and **Supabase Project (`ap-south-1`)** are provisioned in **Mumbai, India** to minimize server-to-database round-trip latency for SSR queries and checkout RPCs serving Indian shoppers.
- **Database Migration Discipline:** Schema changes live exclusively in `supabase/migrations/*.sql` under Git version control and are applied to Staging/Production before or alongside the corresponding Next.js deployment.
- **Connection Pooling:** `@supabase/supabase-js` communicates with Supabase PostgREST over HTTPS and Supabase's managed Supavisor pooler, eliminating serverless PostgreSQL connection exhaustion on Vercel.

---

## 14. Development, Preview and Production Environments

| Dimension | Local Development | PR Preview (Vercel Preview) | Production |
| :--- | :--- | :--- | :--- |
| **Runtime** | `next dev` (`localhost:3000`) | Ephemeral Vercel Preview URL per PR | Vercel Production (`thuljaiahstores.in`) |
| **Database & Auth** | Local Supabase CLI (`supabase start` / Docker) + `seed.sql` | Dedicated Supabase **Staging** project (isolated from prod data) | Dedicated Supabase **Production** project (`ap-south-1`) |
| **Storage Buckets** | Local Supabase Storage emulator | Staging Storage buckets | Production Storage buckets + CDN |
| **Payments** | Razorpay **Test Mode** keys + local webhook tunnel (`ngrok` / CLI) | Razorpay **Test Mode** keys | Razorpay **Live Mode** keys & verified live webhook secret |
| **Email (Resend)** | Resend test/sandbox mode or console logger | Resend test domain / non-customer addresses | Resend verified production domain (`orders@thuljaiahstores.in`) |
| **Rate Limiting** | In-memory sliding-window fallback (or dev Upstash DB) | Staging Upstash Redis | Production Upstash Redis |
| **Cron Jobs** | Manual `POST /api/cron/release-reservations` trigger | Disabled or manual test trigger | Vercel Cron schedule (`*/5 * * * *`) with `CRON_SECRET` |
| **Environment Secrets** | `.env.local` (gitignored, modeled on `.env.example`) | Vercel Preview Env Vars (Staging/Test keys only) | Vercel Production Env Vars (encrypted, strict server-only separation) |

### Environment Promotion & Safety Rules
1. `.env.example` documents every required key with safe placeholder values; no real secrets are ever committed to Git.
2. Production `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `CRON_SECRET` are strictly scoped to Vercel Production server runtime.
3. No unreviewed pull request or unverified database migration is promoted to `main` / Production; CI must pass `eslint`, `tsc --noEmit`, `vitest`, and `next build` before merge.
