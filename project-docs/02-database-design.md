# 02 — Database Design & Transactional Architecture

---

## 1. Database Conventions & Monetary Rules

- **Engine:** PostgreSQL 15+ (Supabase).
- **Primary Keys:** `UUID` via `gen_random_uuid()` on all tables (except 1:1 `profiles.id` and `user_roles.user_id` referencing `auth.users(id)`).
- **Monetary Representation (Zero Floating-Point):**
  - Every price, fee, discount, tax amount, and total uses **`INTEGER`** or **`BIGINT`** in **paise** (`1 INR = 100 paise`).
  - Tax rates (GST) and percentage discounts use **basis points (`INTEGER`)** (`500` = `5.00%`, `1800` = `18.00%`, `10000` = `100.00%`).
- **Timestamps:** `TIMESTAMPTZ NOT NULL DEFAULT now()` for `created_at` and `updated_at`, maintained automatically via a shared `set_updated_at()` trigger function.
- **Soft Deletion vs Archiving:** Products, variants, and categories use `is_active` / `archived_at` instead of hard deletes when referenced by historical orders; `order_items` retain immutable snapshots regardless of catalog edits.

---

## 2. Entity-Relationship Overview

```mermaid
erDiagram
    auth_users ||--|| profiles : "has"
    auth_users ||--o{ user_roles : "assigned"
    auth_users ||--o{ addresses : "owns"
    auth_users ||--o| carts : "has"
    auth_users ||--o{ orders : "places"

    categories ||--o{ categories : "parent"
    categories ||--o{ products : "categorizes"
    products ||--o{ product_variants : "has"
    products ||--o{ product_images : "has"
    product_variants ||--|| inventory : "tracks"
    product_variants ||--o{ inventory_movements : "logs"

    carts ||--o{ cart_items : "contains"
    product_variants ||--o{ cart_items : "referenced_in"

    orders ||--o{ order_items : "snapshots"
    orders ||--o{ payments : "paid_via"
    payments ||--o{ refunds : "refunded_by"
    orders ||--o{ order_status_history : "audits"
    coupons ||--o{ orders : "applied_to"
```

---

## 3. Normalized Table Specifications

### 3.1 Identity, Roles & Addresses

#### 1. `profiles`
Stores customer/admin display profile linked 1:1 to `auth.users`.
- `id` `UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
- `full_name` `TEXT NOT NULL DEFAULT ''`
- `phone` `TEXT` (validated 10-digit/E.164 Indian mobile format via CHECK or app Zod)
- `email` `TEXT NOT NULL` (synced from `auth.users` on creation for admin lookup)
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### 2. `user_roles`
Separates authorization roles from `profiles` to strictly prevent privilege escalation via profile updates.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id` `UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
- `role` `TEXT NOT NULL CHECK (role IN ('customer', 'admin'))`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraints:** `UNIQUE (user_id, role)`
- **Bootstrap:** Trigger on `auth.users` insert automatically creates `profiles` row and `user_roles (role = 'customer')`. Promoting to `'admin'` is only possible via direct SQL migration / service-role CLI, never through public APIs.

#### 3. `addresses`
Saved shipping/billing addresses for authenticated customers.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id` `UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
- `label` `TEXT NOT NULL DEFAULT 'Home'` (e.g., Home, Office, Temple)
- `recipient_name` `TEXT NOT NULL`
- `phone` `TEXT NOT NULL`
- `line1` `TEXT NOT NULL`
- `line2` `TEXT`
- `landmark` `TEXT`
- `city` `TEXT NOT NULL`
- `state` `TEXT NOT NULL`
- `postal_code` `TEXT NOT NULL CHECK (postal_code ~ '^[1-9][0-9]{5}$')` (Indian 6-digit PIN code)
- `country` `TEXT NOT NULL DEFAULT 'IN'`
- `is_default` `BOOLEAN NOT NULL DEFAULT false`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Index:** `UNIQUE INDEX idx_addresses_one_default_per_user ON addresses(user_id) WHERE is_default = true`

---

### 3.2 Catalogue & Inventory

#### 4. `categories`
Supports top-level categories (`Puja Items`, `Kirana Items`, `Ayurvedic General Items`) and subcategories.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `parent_id` `UUID REFERENCES categories(id) ON DELETE RESTRICT`
- `name` `TEXT NOT NULL`
- `slug` `TEXT NOT NULL UNIQUE`
- `description` `TEXT`
- `image_url` `TEXT`
- `sort_order` `INTEGER NOT NULL DEFAULT 0`
- `is_active` `BOOLEAN NOT NULL DEFAULT true`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraint:** `CHECK (id <> parent_id)`

#### 5. `products`
Parent product record (e.g., "Pure Bhimseni Camphor", "Organic Toor Dal", "Ashwagandha Churna").
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `category_id` `UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT`
- `name` `TEXT NOT NULL`
- `slug` `TEXT NOT NULL UNIQUE`
- `short_description` `TEXT`
- `description` `TEXT`
- `brand` `TEXT`
- `hsn_code` `TEXT` (optional Indian GST HSN code, 4–8 digits)
- `gst_rate_bps` `INTEGER NOT NULL DEFAULT 0 CHECK (gst_rate_bps >= 0 AND gst_rate_bps <= 2800)` (e.g., 0, 500, 1200, 1800, 2800)
- `is_featured` `BOOLEAN NOT NULL DEFAULT false`
- `is_active` `BOOLEAN NOT NULL DEFAULT true`
- `attributes` `JSONB NOT NULL DEFAULT '{}'::jsonb` (category-specific metadata: e.g., `{ "shelf_life": "12 months", "usage": "External / Internal", "ingredients": "..." }`)
- `search_vector` `TSVECTOR` (generated column combining `name`, `brand`, `short_description` for fast PostgreSQL full-text search)
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### 6. `product_variants`
Sellable SKUs (e.g., `100g`, `250g`, `500g`, `1kg`, or `Standard` single-variant products). Every product has at least one variant.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `product_id` `UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE`
- `sku` `TEXT NOT NULL UNIQUE`
- `title` `TEXT NOT NULL` (e.g., `250g Pack`, `100ml Bottle`, `Default`)
- `mrp_paise` `INTEGER NOT NULL CHECK (mrp_paise > 0)` (Tax-inclusive MRP)
- `price_paise` `INTEGER NOT NULL CHECK (price_paise > 0 AND price_paise <= mrp_paise)` (Tax-inclusive selling price)
- `weight_grams` `INTEGER CHECK (weight_grams IS NULL OR weight_grams > 0)` (Useful for future courier integration)
- `barcode` `TEXT`
- `is_default` `BOOLEAN NOT NULL DEFAULT false`
- `is_active` `BOOLEAN NOT NULL DEFAULT true`
- `sort_order` `INTEGER NOT NULL DEFAULT 0`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Index:** `UNIQUE INDEX idx_variants_one_default_per_product ON product_variants(product_id) WHERE is_default = true`

#### 7. `product_images`
Images stored in Supabase Storage (`product-images` bucket).
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `product_id` `UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE`
- `variant_id` `UUID REFERENCES product_variants(id) ON DELETE SET NULL` (optional variant-specific image)
- `storage_path` `TEXT NOT NULL` (path inside bucket for safe deletion)
- `url` `TEXT NOT NULL`
- `alt_text` `TEXT NOT NULL DEFAULT ''`
- `sort_order` `INTEGER NOT NULL DEFAULT 0`
- `is_primary` `BOOLEAN NOT NULL DEFAULT false`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Index:** `UNIQUE INDEX idx_images_one_primary_per_product ON product_images(product_id) WHERE is_primary = true`

#### 8. `inventory`
1:1 real-time stock record per `product_variant`.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `variant_id` `UUID NOT NULL UNIQUE REFERENCES product_variants(id) ON DELETE CASCADE`
- `stock_qty` `INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0)` (physical stock on hand)
- `reserved_qty` `INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0 AND reserved_qty <= stock_qty)` (held by active pending checkouts)
- `low_stock_threshold` `INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0)`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Derived Available Stock:** `available_qty = stock_qty - reserved_qty` (enforced via `GENERATED ALWAYS AS (stock_qty - reserved_qty) STORED` or checked atomically in RPCs; a generated column makes querying available stock trivial and guaranteed consistent!).

#### 9. `inventory_movements`
Immutable append-only stock ledger for full auditability.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `variant_id` `UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT`
- `order_id` `UUID REFERENCES orders(id) ON DELETE SET NULL`
- `movement_type` `TEXT NOT NULL CHECK (movement_type IN ('restock', 'adjustment', 'reserve', 'release', 'deduct', 'return'))`
- `qty_delta` `INTEGER NOT NULL CHECK (qty_delta <> 0)`
- `stock_after` `INTEGER NOT NULL`
- `reserved_after` `INTEGER NOT NULL`
- `reason` `TEXT`
- `created_by` `UUID REFERENCES auth.users(id) ON DELETE SET NULL`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

---

### 3.3 Shopping Cart & Coupons

#### 10. `carts`
Supports both authenticated users and anonymous guest visitors.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id` `UUID REFERENCES auth.users(id) ON DELETE CASCADE`
- `guest_token` `TEXT UNIQUE` (opaque UUID/random token stored in signed HTTP-only cookie)
- `coupon_code` `TEXT` (optional applied coupon code, re-validated at checkout)
- `expires_at` `TIMESTAMPTZ` (e.g., 30 days for guest carts)
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraints:**
  - `CHECK ((user_id IS NOT NULL AND guest_token IS NULL) OR (user_id IS NULL AND guest_token IS NOT NULL))`
  - `UNIQUE INDEX idx_carts_one_per_user ON carts(user_id) WHERE user_id IS NOT NULL`

#### 11. `cart_items`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `cart_id` `UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE`
- `variant_id` `UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE`
- `quantity` `INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 99)`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraints:** `UNIQUE (cart_id, variant_id)`

#### 12. `coupons`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `code` `TEXT NOT NULL UNIQUE` (normalized uppercase via CHECK `code = upper(code)`)
- `description` `TEXT`
- `discount_type` `TEXT NOT NULL CHECK (discount_type IN ('percentage', 'flat_paise'))`
- `discount_value` `INTEGER NOT NULL CHECK (discount_value > 0)` (basis points for `percentage` <= 10000, or paise for `flat_paise`)
- `max_discount_paise` `INTEGER CHECK (max_discount_paise IS NULL OR max_discount_paise > 0)` (cap for percentage coupons)
- `min_order_paise` `INTEGER NOT NULL DEFAULT 0 CHECK (min_order_paise >= 0)`
- `usage_limit` `INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0)`
- `usage_count` `INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0)`
- `per_user_limit` `INTEGER NOT NULL DEFAULT 1 CHECK (per_user_limit > 0)`
- `starts_at` `TIMESTAMPTZ NOT NULL`
- `ends_at` `TIMESTAMPTZ`
- `is_active` `BOOLEAN NOT NULL DEFAULT true`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraint:** `CHECK (ends_at IS NULL OR ends_at > starts_at)`

---

### 3.4 Orders, Snapshots, Payments, Refunds & Audit

#### 13. `orders`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `order_number` `TEXT NOT NULL UNIQUE` (human-readable e.g. `TS-20261125-0001` via sequence)
- `user_id` `UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT`
- `status` `TEXT NOT NULL CHECK (status IN ('pending_payment', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'expired', 'refunded'))`
- `payment_method` `TEXT NOT NULL CHECK (payment_method IN ('razorpay', 'cod'))`
- `payment_status` `TEXT NOT NULL CHECK (payment_status IN ('pending', 'paid', 'cod_pending', 'failed', 'partially_refunded', 'refunded'))`
- **Monetary Snapshot Columns (all in integer paise):**
  - `subtotal_paise` `BIGINT NOT NULL CHECK (subtotal_paise >= 0)` (sum of line items at selling price, tax-inclusive)
  - `discount_paise` `BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0)`
  - `shipping_paise` `BIGINT NOT NULL DEFAULT 0 CHECK (shipping_paise >= 0)`
  - `cod_fee_paise` `BIGINT NOT NULL DEFAULT 0 CHECK (cod_fee_paise >= 0)`
  - `tax_included_paise` `BIGINT NOT NULL DEFAULT 0 CHECK (tax_included_paise >= 0)` (informational GST extracted from tax-inclusive prices for invoices)
  - `total_paise` `BIGINT NOT NULL CHECK (total_paise >= 0)` (`subtotal_paise - discount_paise + shipping_paise + cod_fee_paise`)
  - `currency` `TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR')`
- **Snapshots & Metadata:**
  - `coupon_id` `UUID REFERENCES coupons(id) ON DELETE SET NULL`
  - `coupon_code` `TEXT`
  - `shipping_address_snapshot` `JSONB NOT NULL` (immutable copy of address at checkout)
  - `customer_notes` `TEXT`
  - `tracking_carrier` `TEXT` (manual admin entry for Phase 1)
  - `tracking_number` `TEXT` (manual admin entry for Phase 1)
  - `idempotency_key` `TEXT UNIQUE` (prevents duplicate order creation on double-click/retry)
  - `reservation_expires_at` `TIMESTAMPTZ` (`now() + interval '15 minutes'` for `pending_payment` Razorpay orders)
  - `confirmed_at` `TIMESTAMPTZ`
  - `shipped_at` `TIMESTAMPTZ`
  - `delivered_at` `TIMESTAMPTZ`
  - `cancelled_at` `TIMESTAMPTZ`
  - `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### 14. `order_items`
Historical snapshot of every purchased item at order creation time. Never mutated if products/prices change later.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `order_id` `UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE`
- `product_id` `UUID REFERENCES products(id) ON DELETE SET NULL`
- `variant_id` `UUID REFERENCES product_variants(id) ON DELETE SET NULL`
- `product_name` `TEXT NOT NULL`
- `variant_title` `TEXT NOT NULL`
- `sku` `TEXT NOT NULL`
- `hsn_code` `TEXT`
- `gst_rate_bps` `INTEGER NOT NULL DEFAULT 0`
- `image_url` `TEXT`
- `quantity` `INTEGER NOT NULL CHECK (quantity > 0)`
- `unit_mrp_paise` `INTEGER NOT NULL CHECK (unit_mrp_paise > 0)`
- `unit_price_paise` `INTEGER NOT NULL CHECK (unit_price_paise > 0)`
- `line_total_paise` `BIGINT NOT NULL CHECK (line_total_paise > 0)` (`unit_price_paise * quantity`)
- `tax_included_paise` `BIGINT NOT NULL DEFAULT 0`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### 15. `payments`
Tracks payment attempts and captures (Razorpay or COD).
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `order_id` `UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT`
- `provider` `TEXT NOT NULL CHECK (provider IN ('razorpay', 'cod'))`
- `status` `TEXT NOT NULL CHECK (status IN ('created', 'authorized', 'captured', 'failed', 'cod_pending', 'cod_collected'))`
- `amount_paise` `BIGINT NOT NULL CHECK (amount_paise >= 0)`
- `currency` `TEXT NOT NULL DEFAULT 'INR'`
- `razorpay_order_id` `TEXT UNIQUE`
- `razorpay_payment_id` `TEXT UNIQUE`
- `razorpay_signature` `TEXT`
- `method_detail` `TEXT` (e.g., `upi`, `card`, `netbanking`)
- `failure_reason` `TEXT`
- `raw_metadata` `JSONB NOT NULL DEFAULT '{}'::jsonb`
- `paid_at` `TIMESTAMPTZ`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### 16. `refunds`
Tracks full or partial refunds against captured payments.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `order_id` `UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT`
- `payment_id` `UUID NOT NULL REFERENCES payments(id) ON DELETE RESTRICT`
- `amount_paise` `BIGINT NOT NULL CHECK (amount_paise > 0)`
- `status` `TEXT NOT NULL CHECK (status IN ('pending', 'processed', 'failed'))`
- `razorpay_refund_id` `TEXT UNIQUE`
- `reason` `TEXT NOT NULL`
- `initiated_by` `UUID REFERENCES auth.users(id) ON DELETE SET NULL`
- `processed_at` `TIMESTAMPTZ`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### 17. `order_status_history`
Immutable timeline of every status change on an order.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `order_id` `UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE`
- `from_status` `TEXT`
- `to_status` `TEXT NOT NULL`
- `note` `TEXT`
- `changed_by` `UUID REFERENCES auth.users(id) ON DELETE SET NULL`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### 18. `audit_logs`
Security and admin compliance log for sensitive actions.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `actor_id` `UUID REFERENCES auth.users(id) ON DELETE SET NULL`
- `actor_role` `TEXT`
- `action` `TEXT NOT NULL` (e.g., `product.update`, `inventory.adjust`, `order.status_change`, `refund.initiate`, `settings.update`, `coupon.create`)
- `entity_type` `TEXT NOT NULL`
- `entity_id` `UUID`
- `old_values` `JSONB`
- `new_values` `JSONB`
- `ip_address` `TEXT`
- `user_agent` `TEXT`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

---

### 3.5 Supporting Operational Tables

#### 19. `store_settings` (Singleton configuration row)
Allows Admin to manage shipping & COD policies without code deployments.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `singleton_key` `TEXT NOT NULL UNIQUE DEFAULT 'default' CHECK (singleton_key = 'default')`
- `flat_shipping_paise` `INTEGER NOT NULL DEFAULT 4900 CHECK (flat_shipping_paise >= 0)` (e.g. ₹49)
- `free_shipping_threshold_paise` `INTEGER NOT NULL DEFAULT 49900 CHECK (free_shipping_threshold_paise >= 0)` (e.g. ₹499)
- `cod_enabled` `BOOLEAN NOT NULL DEFAULT true`
- `cod_fee_paise` `INTEGER NOT NULL DEFAULT 0 CHECK (cod_fee_paise >= 0)`
- `cod_max_order_paise` `INTEGER NOT NULL DEFAULT 500000 CHECK (cod_max_order_paise >= 0)` (e.g. ₹5,000)
- `reservation_ttl_minutes` `INTEGER NOT NULL DEFAULT 15 CHECK (reservation_ttl_minutes BETWEEN 5 AND 60)`
- `updated_by` `UUID REFERENCES auth.users(id) ON DELETE SET NULL`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### 20. `payment_webhook_events`
Guarantees idempotent webhook processing when Razorpay retries delivery.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `provider` `TEXT NOT NULL DEFAULT 'razorpay'`
- `event_id` `TEXT NOT NULL UNIQUE` (`x-razorpay-event-id` header or derived payload key)
- `event_type` `TEXT NOT NULL`
- `payload` `JSONB NOT NULL`
- `processed_at` `TIMESTAMPTZ`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

---

## 4. Transactional Checkout & Safe Inventory Reservation

All inventory mutations happen inside PostgreSQL **ACID transactions** (`SECURITY DEFINER` RPC functions with explicit `SET search_path = public, pg_temp`) using row-level locking (`SELECT ... FOR UPDATE` ordered deterministically by `variant_id ASC` to prevent deadlocks):

1. **`create_checkout_order(...)` (Transactional RPC):**
   - Validates `idempotency_key` first; if an active order already exists for that key and user, returns it without duplicating.
   - Reads and validates `user_id` cart items, active products/variants, and `store_settings`.
   - Locks `inventory` rows for all cart variants in `ORDER BY variant_id ASC FOR UPDATE`.
   - Verifies `(stock_qty - reserved_qty) >= requested_qty` for every line; if any fails, rolls back entire transaction and returns structured insufficient-stock error.
   - If coupon supplied: locks `coupons` row `FOR UPDATE`, verifies `is_active`, date window, `min_order_paise`, `usage_limit`, and user's prior redemptions in `orders` (`status NOT IN ('cancelled', 'expired')`), then computes discount server-side.
   - Computes `subtotal_paise`, `discount_paise`, `shipping_paise`, `cod_fee_paise`, `tax_included_paise`, and `total_paise` strictly in integer paise.
   - **If `payment_method = 'razorpay'`:**
     - Increments `inventory.reserved_qty += quantity`.
     - Logs `'reserve'` in `inventory_movements`.
     - Inserts `orders` with `status = 'pending_payment'`, `payment_status = 'pending'`, `reservation_expires_at = now() + interval '15 minutes'`.
     - Inserts `order_items` snapshots & `payments` (`status = 'created'`).
   - **If `payment_method = 'cod'`:**
     - Checks `cod_enabled` and `total_paise <= cod_max_order_paise`.
     - Directly deducts `inventory.stock_qty -= quantity` (no pending hold needed).
     - Logs `'deduct'` in `inventory_movements`.
     - Inserts `orders` with `status = 'confirmed'`, `payment_status = 'cod_pending'`, `confirmed_at = now()`.
     - Increments `coupons.usage_count` if coupon used, clears user's `cart_items`, and logs `order_status_history`.
2. **`confirm_razorpay_payment(...)` (Idempotent RPC called by verify action & webhook):**
   - Locks `orders` row `FOR UPDATE`. If already `'paid'` / `'confirmed'`, returns success idempotently.
   - If order expired before webhook arrived, checks whether physical stock is still available; if yes, deducts directly; if not, flags order for automatic refund/manual review.
   - Otherwise, atomically converts reservation into deduction: `stock_qty -= qty`, `reserved_qty -= qty`, logs `'deduct'` in `inventory_movements`, updates `orders` (`status = 'confirmed'`, `payment_status = 'paid'`), updates `payments` (`status = 'captured'`), increments `coupons.usage_count`, clears `cart_items`, and writes `order_status_history`.
3. **`release_expired_reservations()` (Scheduled Cron RPC):**
   - Finds `orders` where `status = 'pending_payment' AND reservation_expires_at < now()`, locks `orders` and `inventory` `FOR UPDATE SKIP LOCKED`, decrements `reserved_qty`, logs `'release'` in `inventory_movements`, and transitions order to `status = 'expired'`.
4. **`cancel_order(...)` (Transactional RPC):**
   - Validates permitted cancellation states (`pending_payment`, `confirmed`, `packed`).
   - Restores `reserved_qty` (if `pending_payment`) or `stock_qty` (if already deducted) and writes `'release'` / `'return'` movement.

---

## 5. Indexing Strategy

| Table | Index | Purpose |
| :--- | :--- | :--- |
| `categories` | `(parent_id, sort_order) WHERE is_active = true` | Fast storefront navigation tree |
| `products` | `(category_id, is_active, is_featured)` | Category & home page filtering |
| `products` | `GIN (search_vector)` | Full-text product search |
| `product_variants` | `(product_id, is_active, price_paise)` | Price range & variant lookup |
| `cart_items` | `(cart_id)` | Fast cart hydration |
| `orders` | `(user_id, created_at DESC)` | Customer order history |
| `orders` | `(status, created_at DESC)` | Admin order queue filtering |
| `orders` | `(reservation_expires_at) WHERE status = 'pending_payment'` | Fast cron expiry scan |
| `order_items` | `(order_id)` | Order detail hydration |
| `payments` | `(order_id)` & `(razorpay_order_id)` | Payment lookup & webhook matching |
| `inventory_movements` | `(variant_id, created_at DESC)` | Stock audit trail |
| `audit_logs` | `(entity_type, entity_id, created_at DESC)` | Admin audit investigation |

---

## 6. Row Level Security (RLS) Policy Matrix

RLS is **enabled (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`) on every public table**. Helper function `public.is_admin()` checks `EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')` (`STABLE SECURITY DEFINER SET search_path = public, pg_temp`).

| Table | Anonymous (`anon`) | Authenticated Customer (`authenticated`) | Admin (`is_admin()`) |
| :--- | :--- | :--- | :--- |
| `profiles` | None | `SELECT`, `UPDATE` own row (`id = auth.uid()`) | `SELECT` all |
| `user_roles` | None | `SELECT` own row only; **NO `INSERT/UPDATE/DELETE`** | `SELECT` all; role changes via DB/CLI only |
| `addresses` | None | Full CRUD where `user_id = auth.uid()` | `SELECT` all |
| `categories` | `SELECT` where `is_active = true` | `SELECT` where `is_active = true` | Full CRUD |
| `products` | `SELECT` where `is_active = true` | `SELECT` where `is_active = true` | Full CRUD |
| `product_variants` | `SELECT` where `is_active = true` | `SELECT` where `is_active = true` | Full CRUD |
| `product_images` | `SELECT` for active products | `SELECT` for active products | Full CRUD |
| `inventory` | `SELECT` (availability only) | `SELECT` | `SELECT`, `UPDATE` (via RPC/admin) |
| `carts` / `cart_items` | None directly (guest carts managed via server-side signed token & service role) | Full CRUD where `cart.user_id = auth.uid()` | `SELECT` |
| `coupons` | None (validated via Server Action) | None directly (validated via Server Action) | Full CRUD |
| `orders` | None | `SELECT` own orders (`user_id = auth.uid()`); writes via RPCs only | `SELECT`, `UPDATE` |
| `order_items` | None | `SELECT` for own orders | `SELECT` |
| `payments` / `refunds` | None | `SELECT` for own orders | `SELECT` (mutations via RPC/server) |
| `order_status_history` | None | `SELECT` for own orders | `SELECT`, `INSERT` |
| `inventory_movements` | None | None | `SELECT` |
| `audit_logs` | None | None | `SELECT` (inserts via server/service role) |
| `store_settings` | `SELECT` (public shipping/COD policy) | `SELECT` | `SELECT`, `UPDATE` |
| `payment_webhook_events` | None | None | `SELECT` (inserts via webhook service role) |
