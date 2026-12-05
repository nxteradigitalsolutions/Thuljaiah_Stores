# 05 — Phased Development Plan & Verification Strategy

---

## 1. Module-by-Module Delivery Roadmap

Development proceeds strictly one module/phase at a time. Each phase ends with tests, typecheck/lint, and review before starting the next.

### Phase 0: Project Foundation & Tooling
- **Scope:** Initialize Next.js (App Router, TypeScript strict), Tailwind CSS, shadcn/ui, ESLint/Prettier, Vitest, Playwright, `.env.example`, `src/lib/env.ts`, `src/lib/money.ts`, `src/lib/errors.ts`, and `src/lib/supabase/{client,server,admin,middleware}.ts`.
- **Dependencies:** Supabase project credentials, local/remote Supabase CLI setup.
- **Exit Criteria:** App boots cleanly, `tsc --noEmit` & `vitest` run, `/api/health` responds `200 OK`, `.env.example` complete.

### Phase 1: Database Schema, Migrations, Seed & RLS Foundation
- **Scope:** Author versioned SQL migrations in `supabase/migrations/`:
  1. Core extensions, `set_updated_at()`, `is_admin()`, `profiles`, `user_roles`, auth user trigger, `addresses`.
  2. `categories`, `products`, `product_variants`, `product_images`, `inventory`, `inventory_movements`.
  3. `carts`, `cart_items`, `coupons`, `store_settings`.
  4. `orders`, `order_items`, `payments`, `refunds`, `order_status_history`, `audit_logs`, `payment_webhook_events`.
  5. Indexes, RLS policies, Storage buckets (`product-images`, `category-images`) + Storage policies.
  6. Transactional RPCs (`create_checkout_order`, `confirm_razorpay_payment`, `release_expired_reservations`, `cancel_order`, `adjust_inventory`).
  7. `supabase/seed.sql` with initial categories (**Puja Items**, **Kirana Items**, **Ayurvedic General Items**) + default `store_settings`.
- **Exit Criteria:** `supabase db reset` applies cleanly; RLS and constraint tests pass.

### Phase 2: Authentication, Profiles & Address Book
- **Scope:** `auth` module, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/account`, `/account/addresses`, role guard helpers (`requireAuth`, `requireAdmin`), rate limiting for auth actions.
- **Exit Criteria:** Customers can register, verify/sign in, reset password, and manage addresses; RLS blocks cross-user access and role escalation.

### Phase 3: Categories, Catalogue & Admin Product/Inventory Management
- **Scope:** `categories`, `catalogue`, `inventory`, and `admin` foundation:
  - Admin layout (`/admin/*`) with role guard & sidebar.
  - Category CRUD (hierarchical, active toggle, image upload).
  - Product & Variant CRUD (SKU, MRP/selling price in paise, HSN, GST bps, attributes, multi-image upload to Supabase Storage).
  - Inventory management screen (stock adjustments with mandatory reason -> `inventory_movements`, low-stock alerts).
  - Cache revalidation hooks (`revalidateTag`).
- **Exit Criteria:** Admin can create Puja/Kirana/Ayurvedic products with variants, images, and stock; audit logs record changes.

### Phase 4: Customer Storefront & Catalogue Discovery
- **Scope:** Storefront layout (responsive header, category navigation, search bar, footer), Home page (`/`), `/products` (full-text search, category filter, price/stock filter, sorting, pagination), `/categories/[slug]`, `/products/[slug]` (gallery, variant selector, MRP/discount badge, GST info, live stock badge).
- **Exit Criteria:** Responsive UI across mobile/desktop; `<Image>` optimized; Lighthouse Performance >= 90 on local/preview build.

### Phase 5: Shopping Cart & Guest-to-User Merge
- **Scope:** `cart` module, signed `ts_guest_cart` cookie, Cart Drawer + `/cart` page, coupon preview/application, and atomic guest cart merge on sign-in.
- **Exit Criteria:** Guest and authenticated carts persist, respect `available_qty`, and merge deterministically on login.

### Phase 6: Transactional Checkout, Razorpay & COD
- **Scope:** `checkout` and `payments` modules:
  - `/checkout` page (saved address selection / inline add, order summary with shipping & free-shipping threshold, payment method selector: Razorpay vs COD, coupon validation).
  - Razorpay Orders API integration, client modal launcher, `verifyRazorpayPaymentAction`, and `POST /api/webhooks/razorpay` with HMAC-SHA256 verification and idempotency.
  - `POST /api/cron/release-reservations` + `vercel.json` cron schedule.
- **Exit Criteria:** Concurrent checkout unit/integration tests prove zero overselling; Razorpay test payments and COD orders transition cleanly; expired holds release stock.

### Phase 7: Orders, Fulfillment, Refunds & Notifications
- **Scope:** `orders` and `notifications` modules:
  - Customer `/account/orders` & `/account/orders/[id]` (timeline, snapshot items, cancel eligible orders).
  - Admin `/admin/orders` & `/admin/orders/[id]` (status transitions, manual tracking carrier/number, mark COD paid, initiate Razorpay refund + optional restock).
  - Admin `/admin/coupons`, `/admin/settings`, `/admin/audit-logs`, and `/admin` KPI dashboard.
  - Resend transactional email templates & non-blocking dispatcher.
- **Exit Criteria:** Full order lifecycle tested end-to-end; emails sent on confirmation/shipment/cancellation/refund.

### Phase 8: Hardening, Performance Audit & Production Readiness
- **Scope:** Security headers/CSP audit, rate-limit verification, Playwright E2E suite, Lighthouse audit (< 3s load target), Vercel Speed Insights setup, GitHub Actions CI (`lint`, `typecheck`, `test`, `build`), production deployment checklist.
- **Exit Criteria:** All tests green, security checklist signed off, Core Web Vitals within target.

---

## 2. Testing Strategy

| Test Type | Tool | Coverage Focus |
| :--- | :--- | :--- |
| **Unit Tests** | Vitest | Paise formatting & GST extraction (`money.ts`), coupon calculation, shipping threshold logic, order state machine transitions, Razorpay signature helper, Zod schemas |
| **Integration Tests** | Vitest + Supabase local/test DB | Transactional `create_checkout_order`, concurrent oversell prevention, reservation expiry release, guest-to-user cart merge, RLS policies (customer vs anon vs admin) |
| **End-to-End Tests** | Playwright | Browse -> search/filter -> guest cart -> login merge -> COD checkout -> order history; Admin login -> create product -> adjust stock -> update order status |
| **Performance & Security** | Lighthouse CI, `npm audit`, CSP check | LCP < 2.5s, CLS < 0.1, total load < 3s on throttled 4G; zero secret leakage in `.next/static` client bundles |

---

## 3. Dependency Graph

```text
Phase 0 (Foundation)
  └── Phase 1 (DB Schema, RPCs & RLS)
        ├── Phase 2 (Auth & Addresses)
        └── Phase 3 (Admin Categories, Products & Inventory)
              └── Phase 4 (Customer Storefront)
                    └── Phase 5 (Cart & Guest Merge)  <-- depends on Phase 2 & 4
                          └── Phase 6 (Checkout, Razorpay & COD)
                                └── Phase 7 (Orders, Refunds & Resend Emails)
                                      └── Phase 8 (Hardening & Perf Audit)
```
