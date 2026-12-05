# Razorpay Payment Integration & Production Configuration

> **Scope:** Authoritative configuration, verification guarantees, webhook operations, and go-live checklist for Thuljaiah Stores online payments.

---

## 1. Security & Verification Architecture

1. **Server-Computed Amounts Only:** Order totals (`total_paise`) are calculated inside the `create_checkout_order` PostgreSQL RPC using database catalog prices, active coupons, and `store_settings`. Browser values are never trusted.
2. **Two-Stage Payment Verification:**
   - **Synchronous Checkout Verification (`verifyRazorpayPaymentAction`):** Verifies `HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)` using `crypto.timingSafeEqual`, fetches the live payment object from `GET https://api.razorpay.com/v1/payments/{id}`, asserts `order_id`, `amount === order.total_paise`, `currency === 'INR'`, and `status === 'captured'`, and finally calls `confirm_razorpay_payment` RPC.
   - **Asynchronous Webhook Authority (`POST /api/webhooks/razorpay`):** Verifies `X-Razorpay-Signature` over the exact raw request body (`await request.text()`) using `RAZORPAY_WEBHOOK_SECRET`, persists `X-Razorpay-Event-Id` in `payment_webhook_events` (`UNIQUE (provider, event_id)`) for strict idempotency, and reconciles `payment.captured`, `payment.failed`, `refund.processed`, and `refund.failed`.
3. **Never Trust Frontend Callbacks Alone:** Razorpay Checkout modal `handler` responses trigger server verification instead of transitioning order status in the client.
4. **Multiple Payment Attempts:** Failed or abandoned Razorpay modal sessions leave inventory held until `reservation_expires_at`. Customers can retry from Checkout or `/account/orders/[id]` via `retryRazorpayPaymentAction`, which calls `create_payment_retry_attempt` (`attempt_number` auto-incremented on `payments`).
5. **Late Capture / Expired Hold Safety:** If a payment settles after `release_expired_reservations` cancelled an unpaid order, `confirm_razorpay_payment` flags `needs_refund = true` so operations/admin can issue a refund without overselling stock.

---

## 2. Environment Variables

Never expose `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, or `CRON_SECRET` with a `NEXT_PUBLIC_` prefix.

| Variable | Visibility | Sandbox / Development | Production |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Public (browser) | `rzp_test_...` | `rzp_live_...` |
| `RAZORPAY_KEY_SECRET` | Server-only | Test key secret | Live key secret (rotated quarterly) |
| `RAZORPAY_WEBHOOK_SECRET` | Server-only | Test webhook secret | Separate Live webhook secret |
| `CRON_SECRET` | Server-only | Random 32+ char token | Vercel Cron secret (`Authorization: Bearer <CRON_SECRET>`) |

---

## 3. Razorpay Dashboard Setup (Live Cutover)

### 3.1 API Keys & Capture Mode
1. Complete Razorpay KYC and activate **Live Mode** in Razorpay Dashboard.
2. Under **Account & Settings -> API Keys**, generate a **Live Key ID** (`rzp_live_...`) and **Live Key Secret**.
3. Ensure **Auto-Capture** is enabled (Payment Capture Settings -> Auto capture all payments) so authorized payments transition to `captured` immediately without sitting uncaptured.

### 3.2 Webhook Configuration
1. Navigate to **Account & Settings -> Webhooks -> Add New Webhook**.
2. **Webhook URL:** `https://<production-domain>/api/webhooks/razorpay`
3. **Secret:** Generate a strong 32+ character random secret and store it as `RAZORPAY_WEBHOOK_SECRET` in Vercel Production environment variables.
4. **Active Events to Subscribe:**
   - `payment.captured`
   - `payment.failed`
   - `refund.processed`
   - `refund.failed`

### 3.3 Content Security Policy (`next.config.ts`)
Verify that response headers allow Razorpay Checkout SDK and modal frames:
- `script-src`: `https://checkout.razorpay.com`
- `frame-src`: `https://api.razorpay.com https://checkout.razorpay.com`
- `connect-src`: `https://lumberjack.razorpay.com https://api.razorpay.com`

---

## 4. Reservation Expiry Cron Job

- Unpaid Razorpay orders reserve variant stock until `reservation_expires_at` (configurable in `store_settings.reservation_ttl_minutes`, default 15 minutes).
- `GET /api/cron/release-reservations` invokes `release_expired_reservations()` every 5 minutes via `vercel.json` (`crons`).
- Requires `Authorization: Bearer <CRON_SECRET>` in production so arbitrary callers cannot trigger batch releases.

---

## 5. Pre-Production & Live Verification Checklist

- [ ] `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` use `rzp_test_*` in Preview/Staging and `rzp_live_*` strictly in Vercel Production.
- [ ] Webhook signature test confirms `401 Unauthorized` when `X-Razorpay-Signature` is missing or invalid.
- [ ] Duplicate `X-Razorpay-Event-Id` test confirms `200 { duplicate: true }` with no duplicate payment confirmation or stock deduction.
- [ ] Run one ₹1 live UPI/card end-to-end order after deployment, verify `payments.status = 'captured'`, `orders.status = 'confirmed'`, and `payment_webhook_events.processing_status = 'processed'`.
- [ ] Test a ₹1 admin refund from Admin Order Detail (`/admin/orders/[id]`), confirm `refund.processed` updates `refunds` and `orders.payment_status`.
