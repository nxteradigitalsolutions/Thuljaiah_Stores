# 04 — Core Flows, State Machines & Module Contracts

---

## 1. Key User & Admin Flows

### 1.1 Guest Cart -> Login -> Atomic Merge Flow
1. **Anonymous Browse & Add to Cart:**
   - Visitor clicks "Add to Cart" -> Server Action `addToCartAction({ variantId, quantity })`.
   - Server checks `supabase.auth.getUser()`. Since unauthenticated, it verifies/creates the signed `ts_guest_cart` cookie (`guest_token`), upserts a `carts` row (`guest_token`), validates live `available_qty >= new_quantity`, and upserts `cart_items`.
2. **Checkout Gate:**
   - Visitor clicks "Proceed to Checkout" -> navigates to `/checkout`.
   - Middleware / Server Component sees no authenticated user -> redirects to `/login?next=/checkout`.
3. **Sign-In / Registration & Merge:**
   - Upon successful login or registration, `auth` triggers `mergeGuestCartAction()` (and `/checkout` also checks for `ts_guest_cart` cookie on mount/load as a safety net).
   - Server locates the guest `carts` row and the user's `carts` row inside a transaction:
     - Sums quantities per `variant_id`, capped at live `available_qty` (and max 99), returning a non-blocking notice if any item quantity was adjusted due to stock limits.
     - Copies guest `coupon_code` if the user's cart has none.
     - Deletes the guest `carts` row and clears `ts_guest_cart` cookie.

---

### 1.2 Checkout Flow (Razorpay vs Cash on Delivery)

```mermaid
flowchart TD
    A["/checkout (Authenticated)"] --> B["Validate address, cart items & coupon"]
    B --> C{"Payment Method?"}
    C -- "COD" --> D["RPC: create_checkout_order('cod')"]
    D --> D1["Deduct stock_qty atomically"]
    D1 --> D2["Order: confirmed / cod_pending"]
    D2 --> D3["Send Resend Confirmation Email"]
    D3 --> G["Redirect /account/orders/[id]?new=1"]

    C -- "Razorpay" --> E["RPC: create_checkout_order('razorpay')"]
    E --> E1["Reserve stock: reserved_qty += qty (15m TTL)"]
    E1 --> E2["Order: pending_payment / pending"]
    E2 --> E3["Create Razorpay Order via API"]
    E3 --> F["Open Razorpay Checkout Modal"]
    F -- "User Pays" --> H["verifyRazorpayPayment Action"]
    H --> I["RPC: confirm_razorpay_payment"]
    I --> I1["stock_qty -= qty, reserved_qty -= qty"]
    I1 --> I2["Order: confirmed / paid + Send Email"]
    I2 --> G
    F -- "Modal Dismissed / Failed" --> J["Order stays pending_payment until paid or 15m TTL expires"]
    K["Razorpay Webhook: payment.captured"] --> I
    L["Cron: release_expired_reservations"] --> M["If >15m & unpaid: reserved_qty -= qty, Order: expired"]
```

---

## 2. Order & Payment State Machines

### 2.1 Order Status Transitions (`orders.status`)
| Current Status | Allowed Next Statuses | Trigger / Actor | Inventory Effect |
| :--- | :--- | :--- | :--- |
| `pending_payment` | `confirmed` | Razorpay verify / webhook | `reserved_qty -= qty`, `stock_qty -= qty` |
| `pending_payment` | `expired` | Scheduled cron (>15m TTL) | `reserved_qty -= qty` |
| `pending_payment` | `cancelled` | Customer / Admin | `reserved_qty -= qty` |
| `confirmed` | `packed`, `cancelled` | Admin (`packed`), Customer/Admin (`cancelled`) | `cancelled`: `stock_qty += qty` |
| `packed` | `shipped`, `cancelled` | Admin | `cancelled`: `stock_qty += qty` |
| `shipped` | `delivered` | Admin | None |
| `delivered` | `refunded` | Admin (via refund flow) | Optional return restock via admin action |

> All transitions are validated in `orders/service.ts` and persisted atomically alongside an `order_status_history` row.

### 2.2 Payment Status (`orders.payment_status`)
- Razorpay: `pending` -> `paid` (or `failed`) -> `partially_refunded` / `refunded`
- COD: `cod_pending` -> `paid` (when admin marks COD collected upon delivery) or `cancelled`

---

## 3. Server Actions & Route Handler Contracts

### 3.1 Storefront & Customer Server Actions
- **Auth (`src/modules/auth/actions.ts`):**
  - `signUpAction(input)` — Creates user, triggers guest cart merge.
  - `signInAction(input)` — Authenticates user, merges guest cart, redirects safely (`next` path validated as relative).
  - `signOutAction()` — Clears session cookie.
  - `requestPasswordResetAction(email)` / `updatePasswordAction(password)`.
- **Cart (`src/modules/cart/actions.ts`):**
  - `addToCartAction({ variantId, quantity })`
  - `updateCartItemAction({ variantId, quantity })` (quantity `0` removes item)
  - `removeCartItemAction({ variantId })`
  - `applyCouponAction({ code })` / `removeCouponAction()`
- **Account & Addresses (`src/modules/auth/address-actions.ts`):**
  - `upsertAddressAction(addressInput)`
  - `deleteAddressAction(addressId)`
  - `setDefaultAddressAction(addressId)`
- **Checkout & Orders (`src/modules/checkout/actions.ts`, `src/modules/orders/actions.ts`):**
  - `placeOrderAction({ addressId, paymentMethod, customerNotes, idempotencyKey })` -> returns `{ orderId, orderNumber, paymentMethod, razorpayOrder? }`
  - `verifyRazorpayPaymentAction({ orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature })`
  - `cancelCustomerOrderAction({ orderId, reason })` (permitted only in `pending_payment` or `confirmed`)

### 3.2 Admin Server Actions
- **Categories (`src/modules/categories/actions.ts`):** `createCategoryAction`, `updateCategoryAction`, `toggleCategoryStatusAction`
- **Catalogue (`src/modules/catalogue/actions.ts`):** `createProductAction`, `updateProductAction`, `upsertVariantAction`, `uploadProductImageAction`, `deleteProductImageAction`, `toggleProductStatusAction`
- **Inventory (`src/modules/inventory/actions.ts`):** `adjustInventoryAction({ variantId, qtyDelta, movementType, reason })`, `updateLowStockThresholdAction`
- **Orders & Refunds (`src/modules/orders/admin-actions.ts`, `src/modules/payments/actions.ts`):**
  - `updateOrderStatusAction({ orderId, toStatus, trackingCarrier?, trackingNumber?, note? })`
  - `markCodCollectedAction({ orderId })`
  - `initiateRefundAction({ orderId, amountPaise, reason, restockItems })`
- **Coupons & Settings (`src/modules/admin/actions.ts`):**
  - `createCouponAction`, `toggleCouponAction`
  - `updateStoreSettingsAction({ flatShippingPaise, freeShippingThresholdPaise, codEnabled, codFeePaise, codMaxOrderPaise, reservationTtlMinutes })`

### 3.3 Route Handlers (`src/app/api/*`)
| Method & Path | Auth | Purpose |
| :--- | :--- | :--- |
| `POST /api/webhooks/razorpay` | `X-Razorpay-Signature` HMAC | Idempotently processes `payment.captured`, `payment.failed`, `refund.processed` |
| `POST /api/cron/release-reservations` | `Authorization: Bearer $CRON_SECRET` | Runs every 5 mins via Vercel Cron to release expired `pending_payment` holds |
| `GET /api/health` | Public (minimal status) | Verifies Next.js & DB readiness without leaking internal details |

---

## 4. Transactional Email Triggers (Resend)

| Event | Trigger Location | Email Content Summary |
| :--- | :--- | :--- |
| **Order Confirmed (COD / Razorpay Paid)** | `placeOrderAction` (COD) / `confirm_razorpay_payment` | Order number, itemized snapshot, GST summary, shipping address, payment method |
| **Order Shipped** | `updateOrderStatusAction` -> `shipped` | Carrier name, tracking number, dispatch date, order link |
| **Order Delivered** | `updateOrderStatusAction` -> `delivered` | Delivery confirmation & invoice summary |
| **Order Cancelled** | `cancelCustomerOrderAction` / `updateOrderStatusAction` | Cancellation confirmation + refund timeline (if prepaid) |
| **Refund Processed** | `initiateRefundAction` / `refund.processed` webhook | Refund amount (₹), Razorpay refund reference, estimated bank credit window |
| **Password Reset / Email Verification** | Supabase Auth (configured with Resend SMTP) | Branded Thuljaiah Stores auth links |

> **Resilience rule:** Email failures must **never** roll back a confirmed order or payment capture. Notification calls are wrapped in non-throwing handlers with structured error logging.
