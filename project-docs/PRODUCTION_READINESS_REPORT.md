# Production Readiness Review — Thuljaiah Stores

> **Review Date:** 2026-11-25  
> **Release Verdict:** **NOT READY FOR PRODUCTION** — The codebase passes unit/mocked-integration tests, TypeScript checks, ESLint, `npm audit` (0 known vulnerabilities), and production `next build --webpack`, **but** several high-severity runtime/security defects, missing rate limits, missing CSP/HSTS headers, unimplemented email notifications, and unexecuted live-environment checks (Playwright E2E, live Supabase concurrency, Razorpay sandbox webhook replay, and Chrome Lighthouse mobile/LCP/INP/CLS) must be resolved before production cutover.

---

## 1. Executive Summary

| Domain | Status | Summary |
| :--- | :--- | :--- |
| **Static Build & Code Quality** | Passed | `vitest run` (`6` files, `56` tests), `tsc --noEmit`, `eslint .`, and `next build --webpack` all exit `0`. |
| **Dependencies (`npm audit`)** | Passed | `0` vulnerabilities across `580` dependencies (`114` prod, `425` dev, `114` optional, `31` peer). |
| **Database Schema & RLS** | Conditional Pass | `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` on all 21 tables, atomic `FOR UPDATE` checkout/inventory RPCs, and server-side pricing. **Blocked by app-side `audit_logs` write defect (Issue #1).** |
| **Payment & Webhook Security** | Conditional Pass | Timing-safe HMAC-SHA256 verification, server-side Razorpay capture check, and `payment_webhook_events` deduplication verified in unit/route tests; **live Razorpay sandbox test not yet executed (no `.env.local`).** |
| **Application Security Headers & Rate Limits** | Action Required | Missing `Content-Security-Policy` & `Strict-Transport-Security` in `next.config.ts`; missing rate limits on coupon/payment actions; Upstash Redis required for multi-instance production throttling. |
| **Performance & Web Vitals** | Partial | Total JS chunks `1,442.3 KB` (`26` chunks; largest chunk `236.1 KB`), SSR TTFB `6–225 ms` locally; **live Chrome LCP/INP/CLS and Lighthouse mobile audit could not run (`DevToolsActivePort` unavailable, `playwright`/`lighthouse` not installed).** |
| **E2E & Live Reliability Verification** | Not Run | No `.env.local`, no Playwright E2E suite, no live Postgres `pgbench`/concurrency run, and transactional Resend email delivery is not yet implemented. |

---

## 2. Issues Found, Root Causes & Recommended Fixes

### Issue 1 — Catalogue & Inventory `audit_logs` Writes Fail Under Production Postgres Privileges
- **Severity:** **High (Security / Auditability / Runtime Bug)**
- **Where:**
  - `src/modules/catalogue/service.ts` lines `228`, `297`, `342`, `439`, `565`, `625`
  - `src/modules/inventory/service.ts` line `126`
- **Root Cause:** Migration `20261125000005_indexes_and_rls.sql` (line `138`) explicitly revokes direct client writes (`REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;`). While `src/modules/admin/service.ts` and `src/modules/payments/service.ts` correctly write `audit_logs` via `createAdminClient()` (`service_role`), `catalogue/service.ts` and `inventory/service.ts` call `.from('audit_logs').insert(...)` using the `authenticated` user client (`supabase`). In unit tests with mocked Supabase clients this passes, whereas against live Supabase PostgreSQL those inserts will be rejected by table privileges (leaving product CRUD, variant updates, image uploads/deletions, and low-stock threshold edits unaudited, or failing if error-checked).
- **Recommended Fix:** Inject/use `createAdminClient()` (`service_role`) exclusively for `audit_logs.insert(...)` after `requireAdmin(supabase)` succeeds in `src/modules/catalogue/service.ts` and `src/modules/inventory/service.ts` (matching `admin/service.ts`), and assert in tests that `adminSupabase` receives the `audit_logs` write.

---

### Issue 2 — Missing `Content-Security-Policy` and `Strict-Transport-Security` Headers
- **Severity:** **High (Security)**
- **Where:** `next.config.ts` lines `22–37`; verified via live `next start` probe (`csp: null`, `hsts: null`).
- **Root Cause:** `next.config.ts` configures `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`, and isolates SVG image responses, but omits `Content-Security-Policy` and `Strict-Transport-Security` on application routes `/(.*)`.
- **Recommended Fix:** Add `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (in production) and a restrictive `Content-Security-Policy` header permitting:
  - `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com` (or nonce-based scripts via `src/proxy.ts`)
  - `frame-src https://api.razorpay.com https://checkout.razorpay.com`
  - `connect-src 'self' https://*.supabase.co https://api.razorpay.com https://lumberjack.razorpay.com`
  - `img-src 'self' data: blob: https://*.supabase.co`

---

### Issue 3 — Incomplete Rate-Limiting Coverage & Serverless In-Memory Fallback Risk
- **Severity:** **High (Security / Abuse Prevention)**
- **Where:** `src/modules/cart/actions.ts` (`applyCouponAction`), `src/modules/payments/actions.ts` (`verifyRazorpayPaymentAction`, `retryRazorpayPaymentAction`, `recordPaymentFailureAction`), `src/app/api/webhooks/razorpay/route.ts`, and `src/lib/rate-limit.ts`.
- **Root Cause:**
  1. `checkRateLimit` is wired to `auth/actions.ts` and `placeOrderAction`, but **not** to `applyCouponAction` (allowing automated coupon code guessing/enumeration) or Razorpay payment/retry actions (allowing gateway API quota spam).
  2. When `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` are unset (both optional in `src/lib/env.ts`), `checkRateLimit` silently falls back to an in-memory `Map` per serverless isolate, which does not enforce limits across concurrent Vercel instances.
- **Recommended Fix:**
  - Add `checkRateLimit` guards on `applyCouponAction` (`cart:coupon:<actor>:<ip>`, e.g., `15/min`) and `retryRazorpayPaymentAction` / `verifyRazorpayPaymentAction` (`pay:retry:<userId>`, `pay:verify:<userId>`).
  - Require `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Vercel Production (and log a startup warning if `NODE_ENV === 'production'` without Redis).

---

### Issue 4 — Transactional Notifications (`RESEND_API_KEY`) Not Yet Implemented
- **Severity:** **High (Business / Reliability Gap)**
- **Where:** `.env.example`, `src/lib/env.ts`, `project-docs/04-api-and-flows.md` vs. `src/modules/` (no `notifications` module or `resend` client).
- **Root Cause:** Environment variables (`RESEND_API_KEY`, `EMAIL_FROM`) are declared in `env.ts` and `.env.example`, and architectural docs specify transactional emails for order confirmation, payment capture, shipping dispatch, cancellation, and refund, but no Resend module or trigger is implemented yet.
- **Recommended Fix:** Implement `src/modules/notifications/` using Resend with idempotent failure-tolerant dispatch (fire-and-log so email provider latency never blocks checkout or webhook `200` responses).

---

### Issue 5 — Unbounded In-Memory Catalog / Inventory / Reporting Scans at Scale
- **Severity:** **Medium (Performance / Scalability)**
- **Where:**
  - `src/modules/catalogue/service.ts` lines `40–69` & `src/modules/catalogue/repository.ts` lines `148–298`
  - `src/modules/inventory/repository.ts` lines `13–93`
  - `src/modules/admin/repository.ts` lines `74–198` (`fetchAdminDashboardOverview`) and lines `445–560` (`fetchAdminReportsData`)
- **Root Cause:**
  - `searchPublicProducts` loads `getCachedPublicProducts()` (all active products + variants + images), calls `hydrateLiveAvailability` with every active `variant_id` across the store in a single `.in(...)` query, and filters/paginates in JS instead of paginating in Postgres first and hydrating only the 12 visible page items.
  - `queryAdminInventoryFromDb` fetches the full `inventory` table and paginates in memory.
  - `fetchAdminDashboardOverview` and `fetchAdminReportsData` fetch all `orders` and `order_items` rows for JS aggregation rather than SQL `GROUP BY` views/RPCs.
- **Recommended Fix:**
  - Hydrate live availability only on the sliced 12-item page (`filterAndPaginateProducts` before `hydrateLiveAvailability` when `inStockOnly` is false, or push category/price/stock/pagination into a Supabase RPC using the existing `pg_trgm` GIN index).
  - Move `queryAdminInventoryFromDb` search/filtering/pagination to Postgres `.range()`.
  - Create PostgreSQL summary RPCs (`admin_dashboard_metrics`, `admin_sales_reports`) before historical order volume exceeds ~10,000 rows.

---

### Issue 6 — Minor `select('*')` Usage & `next.config.ts` Build Mode Workaround
- **Severity:** **Low (Security Hygiene / Developer Tooling)**
- **Where:**
  - `src/modules/cart/repository.ts:345` (`coupons` `.select('*')`), `src/modules/catalogue/service.ts:410, 423, 556` (`product_variants` / `product_images` `.select('*')`).
  - `package.json:7` (`"build": "next build --webpack"`).
- **Root Cause:** Minor `select('*')` queries fetch full row shapes instead of explicit columns; Next.js `16.4.6` Turbopack PostCSS worker panicked on Windows `globals.css`, requiring `--webpack` for production builds.
- **Recommended Fix:** Replace remaining `.select('*')` calls with explicit column projections; verify whether upgrading Next.js/Tailwind resolves Turbopack Windows PostCSS worker stability (or retain `--webpack` in CI/Vercel).

---

### Issue 7 — No Live Environment Integration, Playwright E2E, or Chrome Web Vitals Run Yet
- **Severity:** **Critical (Release Gate)**
- **Where:** Workspace has no `.env.local` (no Supabase/Razorpay/Upstash credentials), no Playwright (`@playwright/test`) E2E suite, and no live Chrome Lighthouse / Core Web Vitals run (`DevToolsActivePort` unavailable locally).
- **Root Cause:** Database RPC concurrency (`create_checkout_order`, `confirm_razorpay_payment`, `release_expired_reservations`, `cancel_order`), RLS policy enforcement on PostgreSQL, Razorpay Checkout modal + live webhook delivery, and real-network mobile LCP/INP/CLS have only been verified against mocks and static migration inspection.
- **Recommended Fix:** Execute the staging release verification suite in Section 4 before opening live traffic.

---

## 3. Audits & Tests Performed (Observed Results)

### 3.1 Automated Unit & Mocked-Integration Tests (`npm test`)
Executed `vitest run` (`6` test files, `56` tests passed, `0` failed):
- [rls-migration-audit.test.ts](file:///c:/Users/tk486/Downloads/Thuljaiah_Stores/tests/auth/rls-migration-audit.test.ts) (`4` tests): Verified RLS enabled on all 21 tables, `REVOKE INSERT/UPDATE/DELETE` on `user_roles` and immutable ledgers, customer-only `handle_new_user()`, and zero client write policies on `user_roles`.
- [auth-security.test.ts](file:///c:/Users/tk486/Downloads/Thuljaiah_Stores/tests/auth/auth-security.test.ts) (`13` tests): Proxy auth redirects (`/account`, `/checkout`, `/admin`), `requireAuth`/`requireAdmin`, open-redirect protection, signup role injection rejection, cross-customer isolation (`addresses`, `orders`), expired session handling, password reset, and `checkRateLimit`.
- [catalog-inventory.test.ts](file:///c:/Users/tk486/Downloads/Thuljaiah_Stores/tests/catalog/catalog-inventory.test.ts) (`10` tests): Unauthenticated & customer RBAC blocking, product/variant validation, duplicate SKU handling, price <= MRP enforcement, Storage MIME/5MB validation, atomic `adjust_inventory` RPC call, and search/filter/sort/pagination.
- [cart-and-checkout.test.ts](file:///c:/Users/tk486/Downloads/Thuljaiah_Stores/tests/checkout/cart-and-checkout.test.ts) (`11` tests): Quantity bounds, live stock cap, client price tampering rejection, stale price re-hydration, simulated parallel last-unit contention (`1` win / `1` `INSUFFICIENT_STOCK`), `idempotencyKey` replay, failed Razorpay init rollback (`cancel_order`), signed guest cookie verification, `/api/cron/release-reservations` `CRON_SECRET` enforcement, and SQL `FOR UPDATE` audit.
- [razorpay-payments.test.ts](file:///c:/Users/tk486/Downloads/Thuljaiah_Stores/tests/payments/razorpay-payments.test.ts) (`12` tests): Payment/webhook HMAC verification, server-side capture validation (order/amount/currency/status), cross-user block, retry attempts + reservation expiry block, `POST /api/webhooks/razorpay` (`401` bad sig, `200` `payment.captured`, `200` duplicate `23505`, `payment.failed`, `refund.processed`), and admin refund bounds/RBAC.
- [admin-dashboard.test.ts](file:///c:/Users/tk486/Downloads/Thuljaiah_Stores/tests/admin/admin-dashboard.test.ts) (`6` tests): Admin RBAC across all dashboard endpoints, KPI/trend aggregation, report valuation, paginated orders + privacy-safe customer fields, fulfillment/COD/cancellation workflows, and coupon/settings audit trails.

### 3.2 TypeScript, Lint, Dependency Security & Production Build
- `tsc --noEmit`: Passed (`0` errors).
- `eslint .`: Passed (`0` errors/warnings).
- `npm audit --json`: Passed (`0` vulnerabilities across `580` packages).
- `npm run build` (`next build --webpack`): Passed; `26` client JS chunks totaling `1,442.3 KB` uncompressed (largest single chunk `236.1 KB`, React/Next framework chunk `213.8 KB`).

### 3.3 Live Production Server (`next start`) Route, Header & TTFB Probe
Probed local `next start` (using storefront fallback catalog because `.env.local` is absent):
- `/` -> `200`, `225 ms` TTFB, `62,333 B`, `Cache-Control: s-maxage=300, stale-while-revalidate=31535700`, `X-Frame-Options: DENY`
- `/products` -> `200`, `182 ms` TTFB, `80,842 B`, `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`
- `/categories/puja-items` -> `200`, `23 ms` TTFB, `62,780 B`
- `/cart` -> `200`, `14 ms` TTFB, `38,910 B`, `Cache-Control: s-maxage=31536000` (static HTML shell hydrated client-side)
- `/login` -> `200`, `124 ms` TTFB, `43,836 B`
- `/admin`, `/checkout`, `/account` -> `307` redirect to `/login?next=...` (`6–13 ms`)
- `/api/webhooks/razorpay` (invalid `X-Razorpay-Signature`) -> `401` (`48 ms`)
- `/api/cron/release-reservations` (no bearer token) -> `401` (`18 ms`)

### 3.4 Checks Not Executed Locally (Tooling / Environment Absence)
- **Chrome DevTools / Lighthouse / LCP, INP, CLS & Mobile Network Throttling:** Could not execute (`DevToolsActivePort` not active in Chrome; `playwright` and `lighthouse` packages are not installed in `package.json`).
- **Playwright End-to-End Browser Flows & Live PostgreSQL Concurrency Tests:** Not executed because no `.env.local`, Supabase instance, or Playwright test runner exists in the repo.

---

## 4. Remaining Production Risks & Go-Live Checklist

1. **Critical — Fix `audit_logs` client privilege bug** in `src/modules/catalogue/service.ts` and `src/modules/inventory/service.ts` so all admin audit writes use `createAdminClient()`.
2. **Critical — Provision & Verify Live Secrets:** Configure Supabase URL/Keys, `GUEST_CART_COOKIE_SECRET` (32+ bytes), `CRON_SECRET`, live/test `RAZORPAY_*` secrets, and `UPSTASH_REDIS_REST_*` in Vercel environments before go-live.
3. **High — Add CSP + HSTS headers** in `next.config.ts` and rate limits on `applyCouponAction` + payment actions.
4. **High — Execute Live Staging Verification Suite:**
   - Apply migrations `/supabase/migrations/001–006` and verify `adjust_inventory`, `create_checkout_order`, `confirm_razorpay_payment`, `cancel_order`, and `release_expired_reservations` directly against PostgreSQL.
   - Run real parallel checkout stress tests (2+ concurrent transactions competing for final stock unit) against Postgres to verify `FOR UPDATE` row locking without overselling.
   - Run Razorpay test-mode payment, failed-payment recovery, duplicate webhook delivery, and refund test against staging `/api/webhooks/razorpay`.
   - Install Playwright + run mobile/desktop E2E flows and Lighthouse mobile audits (`LCP < 2.5s`, `INP < 200ms`, `CLS < 0.1`, target total load `< 3s`).
5. **Medium — Verify Backup & Recovery:** Confirm Supabase automated daily backups / Point-in-Time Recovery (PITR) are enabled on the production project and test a staging restore drill before launch.
6. **High (if required for Day 1 launch) — Implement Resend transactional emails** for order confirmation, payment capture, dispatch tracking, cancellation, and refunds.
