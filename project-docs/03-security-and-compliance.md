# 03 — Security & Compliance Architecture

---

## 1. Threat Model & Security Controls Summary

| Threat | Mitigation |
| :--- | :--- |
| **Client price / total tampering** | Checkout RPC reads `price_paise`, `gst_rate_bps`, `coupons`, and `store_settings` exclusively from PostgreSQL. Client only sends `addressId`, `paymentMethod`, `couponCode`, and `idempotencyKey`. |
| **Privilege escalation to Admin** | Roles live in dedicated `user_roles` table with **zero client write RLS policies**. Admin routes, Server Actions, and RPCs all check `is_admin()` independently. |
| **Bypassing payment verification** | Order only moves to `confirmed` / `paid` after server-side HMAC-SHA256 verification of Razorpay signature (`razorpay_order_id\|razorpay_payment_id`) OR verified Razorpay webhook (`X-Razorpay-Signature`), plus amount & currency match check. |
| **Overselling / race conditions** | Inventory `FOR UPDATE` row locks ordered by `variant_id` inside atomic PostgreSQL checkout RPCs; `CHECK (reserved_qty <= stock_qty)` constraint at DB level. |
| **Service-role key exposure** | `src/lib/supabase/admin.ts` imports `'server-only'`; no `NEXT_PUBLIC_` prefix; never passed to props or browser bundles. |
| **Cross-customer data leakage (IDOR)** | RLS enforces `auth.uid() = user_id` on `profiles`, `addresses`, `carts`, `orders`, `order_items`, `payments`, `refunds`, and `order_status_history`. |
| **Brute-force / abuse** | Rate limiting on auth, cart/coupon checks, checkout initiation, and webhook endpoints. |

---

## 2. Authentication & Session Security

- **Provider:** Supabase Auth with Email & Password.
- **Session Transport:** Managed by `@supabase/ssr` using `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookies.
- **Server Auth Verification:** Every Server Component and Server Action calls `await supabase.auth.getUser()` to cryptographically verify the JWT with Supabase Auth (never relying solely on unverified `getSession()` cookies).
- **Password Policy:** Minimum 8 characters, complexity enforced via Supabase Auth config and Zod registration schema. Email verification required before checkout (or enforced at signup depending on Supabase project setting — recommended: require email verification on signup with smooth resend flow).
- **Guest Cart Token Security:** Guest cart cookie (`ts_guest_cart`) stores `<cart_token>.<hmac_sha256_signature>` signed with `GUEST_CART_COOKIE_SECRET` in an `HttpOnly`, `SameSite=Lax`, `Path=/` cookie so visitors cannot forge or enumerate another visitor's `guest_token`.

---

## 3. Authorization & Anti-Escalation Rules

1. **Admin Guard Layers (Defense in Depth):**
   - **Layer 1 (Middleware):** Redirects unauthenticated `/admin/*` requests to `/login`.
   - **Layer 2 (`src/app/admin/layout.tsx`):** Server Component calls `requireAdmin()`, querying `user_roles` for `role = 'admin'`; returns `notFound()` or redirects to `/` if unauthorized.
   - **Layer 3 (Every Admin Server Action):** Independently calls `await requireAdmin()` before executing business logic.
   - **Layer 4 (PostgreSQL RLS & RPCs):** Every admin table policy and admin RPC asserts `public.is_admin()`.
2. **`SECURITY DEFINER` Function Safety:**
   - Every `SECURITY DEFINER` PostgreSQL function sets `SET search_path = public, pg_temp` to prevent search-path hijacking, and explicitly checks caller identity (`auth.uid()` or service-role context) before mutating data.

---

## 4. Payment & Webhook Security (Razorpay)

1. **Razorpay Order Creation:**
   - Server computes `total_paise` inside `create_checkout_order`, then calls Razorpay Orders API (`amount: total_paise, currency: 'INR', receipt: order_number`).
2. **Checkout Callback Verification (`/checkout` -> `verifyRazorpayPayment` Server Action):**
   - Computes `expected = HMAC_SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)`.
   - Compares using `crypto.timingSafeEqual`.
   - Fetches payment details from Razorpay API or verifies amount/currency before calling `confirm_razorpay_payment` RPC.
3. **Webhook Verification (`/api/webhooks/razorpay`):**
   - Reads **raw request text** (`await req.text()`) before JSON parsing.
   - Verifies `X-Razorpay-Signature` header against `HMAC_SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)` using `crypto.timingSafeEqual`.
   - Inserts `x-razorpay-event-id` into `payment_webhook_events` (`ON CONFLICT DO NOTHING`) for strict idempotency.
   - Handles `payment.captured`, `payment.failed`, `refund.processed`, and `refund.failed`.
   - Verifies `payload.payment.entity.amount === order.total_paise` and `currency === 'INR'`.

---

## 5. Input Validation, Storage & Rate Limiting

### 5.1 Input Validation
- All Server Actions and API Route Handlers validate payloads with **Zod** (`safeParse`) and sanitize rich/plain text inputs.
- No raw SQL string concatenation anywhere; all queries use parameterized Supabase client or typed PostgreSQL RPC parameters.

### 5.2 Supabase Storage (`product-images` & `category-images`)
- **Read:** Public CDN read for storefront display.
- **Write/Delete:** Restricted by Storage RLS policies exclusively to `public.is_admin()`.
- **Upload Validation:** Server-side MIME allowlist (`image/jpeg`, `image/png`, `image/webp`) and file size cap (e.g., max 5 MB per image).

### 5.3 Rate Limiting
Sensitive endpoints protected via sliding-window rate limiter (`src/lib/rate-limit.ts` backed by Upstash Redis in production, with safe in-memory fallback for local dev):
- **Login / Register / Password Reset:** 5–10 requests / minute per IP + email key.
- **Coupon Validation:** 15 requests / minute per user/IP (prevents brute-forcing coupon codes).
- **Checkout Order Creation:** 10 requests / minute per user.
- **Webhook Endpoint:** Signature-verified immediately; malformed/unverified requests rejected with `401` before DB writes.

### 5.4 Security Headers (`next.config.ts`)
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `Strict-Transport-Security` (via Vercel/HTTPS) and Content-Security-Policy permitting Razorpay Checkout (`https://checkout.razorpay.com`, `https://api.razorpay.com`) and Supabase origins only.
