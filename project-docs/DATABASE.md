# Database Reference — Thuljaiah Stores (PostgreSQL / Supabase)

> **Migrations Source:** `/supabase/migrations/20261125000001_*.sql` through `20261125000006_*.sql`  
> **Seed Source (Dev/Test Only):** `/supabase/seed.sql`  
> **Monetary & Tax Convention:** All monetary amounts use `INTEGER` or `BIGINT` in **paise** (`1 INR = 100 paise`). Zero floating-point types are used. Tax rates and percentage discounts use **basis points (`INTEGER`)** (`500` = `5.00%`).

---

## 1. Migration Inventory

| Migration File | Scope |
| :--- | :--- |
| `20261125000001_extensions_and_auth_rbac.sql` | `pgcrypto`, `pg_trgm`, `set_updated_at()`, `profiles`, `user_roles`, `is_admin()`, `handle_new_user()`, `addresses` |
| `20261125000002_catalog_and_inventory.sql` | `categories`, `products`, `product_variants`, `product_images`, `inventory`, auto-inventory trigger |
| `20261125000003_carts_coupons_and_settings.sql` | `carts`, `cart_items`, `coupons`, `store_settings` (+ default row) |
| `20261125000004_orders_payments_shipments_and_audit.sql` | `order_number_seq`, `orders`, `order_items`, `inventory_movements`, `payments`, `refunds`, `shipments`, `order_status_history`, `audit_logs`, `payment_webhook_events` |
| `20261125000005_indexes_and_rls.sql` | Performance & partial unique indexes, RLS enablement on all 21 tables, privilege revocations, RLS policies, Storage buckets & policies |
| `20261125000006_transactional_functions.sql` | `set_default_address`, `merge_guest_cart`, `adjust_inventory`, `create_checkout_order`, `create_payment_retry_attempt`, `confirm_razorpay_payment`, `mark_razorpay_payment_failed`, `release_expired_reservations`, `cancel_order`, `admin_update_order_status` |

---

## 2. Complete Table, Column, Relationship & Constraint Catalog

### 2.1 `public.profiles`
Customer and admin profile metadata linked 1:1 with `auth.users`.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | — | `PRIMARY KEY`, `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `full_name` | `TEXT` | NOT NULL | `''` | — |
| `email` | `TEXT` | NOT NULL | — | — |
| `phone` | `TEXT` | NULL | — | `CHECK (phone IS NULL OR phone ~ '^(\+91)?[6-9][0-9]{9}$')` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_profiles_updated_at` |

---

### 2.2 `public.user_roles`
Isolated authorization role assignments. **Privilege escalation protection:** `INSERT/UPDATE/DELETE` revoked from `anon` and `authenticated`; zero client write RLS policies.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `user_id` | `UUID` | NOT NULL | — | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `role` | `TEXT` | NOT NULL | — | `CHECK (role IN ('customer', 'admin'))` |
| `assigned_by` | `UUID` | NULL | — | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

- **Unique Constraint:** `uq_user_roles_user_role` on `(user_id, role)`.
- **Index:** `idx_user_roles_user_id` on `(user_id)`.

---

### 2.3 `public.addresses`
Customer saved delivery addresses (Indian PIN code validated).

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `user_id` | `UUID` | NOT NULL | — | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `label` | `TEXT` | NOT NULL | `'Home'` | `CHECK (length(trim(label)) BETWEEN 1 AND 50)` |
| `recipient_name` | `TEXT` | NOT NULL | — | `CHECK (length(trim(recipient_name)) BETWEEN 2 AND 120)` |
| `phone` | `TEXT` | NOT NULL | — | `CHECK (phone ~ '^(\+91)?[6-9][0-9]{9}$')` |
| `line1` | `TEXT` | NOT NULL | — | `CHECK (length(trim(line1)) BETWEEN 3 AND 250)` |
| `line2` | `TEXT` | NULL | — | — |
| `landmark` | `TEXT` | NULL | — | — |
| `city` | `TEXT` | NOT NULL | — | `CHECK (length(trim(city)) BETWEEN 2 AND 100)` |
| `state` | `TEXT` | NOT NULL | — | `CHECK (length(trim(state)) BETWEEN 2 AND 100)` |
| `postal_code` | `TEXT` | NOT NULL | — | `CHECK (postal_code ~ '^[1-9][0-9]{5}$')` |
| `country` | `TEXT` | NOT NULL | `'IN'` | `CHECK (country = 'IN')` |
| `is_default` | `BOOLEAN` | NOT NULL | `false` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_addresses_updated_at` |

- **Indexes:** `idx_addresses_one_default_per_user` (`UNIQUE` on `(user_id) WHERE is_default = true`), `idx_addresses_user_id` on `(user_id)`.

---

### 2.4 `public.categories`
Hierarchical product categories (Puja Items, Kirana Items, Ayurvedic General Items, and subcategories).

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `parent_id` | `UUID` | NULL | — | `REFERENCES public.categories(id) ON DELETE RESTRICT` |
| `name` | `TEXT` | NOT NULL | — | `CHECK (length(trim(name)) BETWEEN 2 AND 120)` |
| `slug` | `TEXT` | NOT NULL | — | `UNIQUE`, `CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')` |
| `description` | `TEXT` | NULL | — | — |
| `image_url` | `TEXT` | NULL | — | — |
| `sort_order` | `INTEGER` | NOT NULL | `0` | — |
| `is_active` | `BOOLEAN` | NOT NULL | `true` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_categories_updated_at` |

- **Check Constraint:** `chk_categories_no_self_parent` (`parent_id IS NULL OR id <> parent_id`).
- **Index:** `idx_categories_parent_sort` on `(parent_id, sort_order) WHERE is_active = true`.

---

### 2.5 `public.products`
Parent product catalogue entity with tax/HSN metadata and full-text search vector.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `category_id` | `UUID` | NOT NULL | — | `REFERENCES public.categories(id) ON DELETE RESTRICT` |
| `name` | `TEXT` | NOT NULL | — | `CHECK (length(trim(name)) BETWEEN 2 AND 200)` |
| `slug` | `TEXT` | NOT NULL | — | `UNIQUE`, `CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')` |
| `short_description` | `TEXT` | NULL | — | — |
| `description` | `TEXT` | NULL | — | — |
| `brand` | `TEXT` | NULL | — | — |
| `hsn_code` | `TEXT` | NULL | — | `CHECK (hsn_code IS NULL OR hsn_code ~ '^[0-9]{4,8}$')` |
| `gst_rate_bps` | `INTEGER` | NOT NULL | `0` | `CHECK (gst_rate_bps >= 0 AND gst_rate_bps <= 2800)` |
| `is_featured` | `BOOLEAN` | NOT NULL | `false` | — |
| `is_active` | `BOOLEAN` | NOT NULL | `true` | — |
| `attributes` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `search_vector` | `TSVECTOR` | NULL | Generated | `GENERATED ALWAYS AS (...) STORED` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_products_updated_at` |

- **Indexes:** `idx_products_category_active_featured` on `(category_id, is_active, is_featured, created_at DESC)`, `idx_products_search_vector` (`GIN (search_vector)`), `idx_products_name_trgm` (`GIN (name gin_trgm_ops)`).

---

### 2.6 `public.product_variants`
Sellable SKUs with tax-inclusive pricing in paise and parcel dimensions/weight for future courier integration.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `product_id` | `UUID` | NOT NULL | — | `REFERENCES public.products(id) ON DELETE CASCADE` |
| `sku` | `TEXT` | NOT NULL | — | `UNIQUE`, `CHECK (length(trim(sku)) BETWEEN 2 AND 64)` |
| `title` | `TEXT` | NOT NULL | — | `CHECK (length(trim(title)) BETWEEN 1 AND 120)` |
| `mrp_paise` | `INTEGER` | NOT NULL | — | `CHECK (mrp_paise > 0)` |
| `price_paise` | `INTEGER` | NOT NULL | — | `CHECK (price_paise > 0 AND price_paise <= mrp_paise)` |
| `weight_grams` | `INTEGER` | NULL | — | `CHECK (weight_grams IS NULL OR weight_grams > 0)` |
| `length_cm` | `INTEGER` | NULL | — | `CHECK (length_cm IS NULL OR length_cm > 0)` |
| `width_cm` | `INTEGER` | NULL | — | `CHECK (width_cm IS NULL OR width_cm > 0)` |
| `height_cm` | `INTEGER` | NULL | — | `CHECK (height_cm IS NULL OR height_cm > 0)` |
| `barcode` | `TEXT` | NULL | — | — |
| `is_default` | `BOOLEAN` | NOT NULL | `false` | — |
| `is_active` | `BOOLEAN` | NOT NULL | `true` | — |
| `sort_order` | `INTEGER` | NOT NULL | `0` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_product_variants_updated_at` |

- **Indexes:** `idx_variants_one_default_per_product` (`UNIQUE` on `(product_id) WHERE is_default = true`), `idx_product_variants_product_active_price` on `(product_id, is_active, price_paise)`.
- **Trigger:** `trg_product_variants_create_inventory` auto-creates a `0`-stock row in `inventory`.

---

### 2.7 `public.product_images`
Product and optional variant imagery stored in Supabase Storage (`product-images` bucket).

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `product_id` | `UUID` | NOT NULL | — | `REFERENCES public.products(id) ON DELETE CASCADE` |
| `variant_id` | `UUID` | NULL | — | `REFERENCES public.product_variants(id) ON DELETE SET NULL` |
| `storage_path` | `TEXT` | NOT NULL | — | — |
| `url` | `TEXT` | NOT NULL | — | — |
| `alt_text` | `TEXT` | NOT NULL | `''` | — |
| `sort_order` | `INTEGER` | NOT NULL | `0` | — |
| `is_primary` | `BOOLEAN` | NOT NULL | `false` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

- **Indexes:** `idx_images_one_primary_per_product` (`UNIQUE` on `(product_id) WHERE is_primary = true`), `idx_product_images_product_sort` on `(product_id, sort_order)`.

---

### 2.8 `public.inventory`
1:1 live stock tracking per variant, preventing overselling via `CHECK (reserved_qty <= stock_qty)` and generated `available_qty`.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `variant_id` | `UUID` | NOT NULL | — | `UNIQUE`, `REFERENCES public.product_variants(id) ON DELETE CASCADE` |
| `stock_qty` | `INTEGER` | NOT NULL | `0` | `CHECK (stock_qty >= 0)` |
| `reserved_qty` | `INTEGER` | NOT NULL | `0` | `CHECK (reserved_qty >= 0 AND reserved_qty <= stock_qty)` |
| `available_qty` | `INTEGER` | NULL | Generated | `GENERATED ALWAYS AS (stock_qty - reserved_qty) STORED` |
| `low_stock_threshold` | `INTEGER` | NOT NULL | `5` | `CHECK (low_stock_threshold >= 0)` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_inventory_updated_at` |

- **Index:** `idx_inventory_low_stock` on `(variant_id) WHERE available_qty <= low_stock_threshold`.

---

### 2.9 `public.carts` & `public.cart_items`

#### `public.carts`
| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `user_id` | `UUID` | NULL | — | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `guest_token` | `TEXT` | NULL | — | `UNIQUE` |
| `coupon_code` | `TEXT` | NULL | — | — |
| `expires_at` | `TIMESTAMPTZ` | NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_carts_updated_at` |

- **Check Constraint:** `chk_carts_owner` ensures exactly one of `user_id` or `guest_token` is non-null.
- **Indexes:** `idx_carts_one_per_user` (`UNIQUE` on `(user_id) WHERE user_id IS NOT NULL`), `idx_carts_guest_expires` on `(expires_at) WHERE guest_token IS NOT NULL`.

#### `public.cart_items`
| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `cart_id` | `UUID` | NOT NULL | — | `REFERENCES public.carts(id) ON DELETE CASCADE` |
| `variant_id` | `UUID` | NOT NULL | — | `REFERENCES public.product_variants(id) ON DELETE CASCADE` |
| `quantity` | `INTEGER` | NOT NULL | — | `CHECK (quantity > 0 AND quantity <= 99)` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_cart_items_updated_at` |

- **Unique Constraint:** `uq_cart_items_cart_variant` on `(cart_id, variant_id)`.
- **Index:** `idx_cart_items_cart_id` on `(cart_id)`.

---

### 2.10 `public.coupons`
Promotional coupon definitions validated strictly on the server.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `code` | `TEXT` | NOT NULL | — | `UNIQUE`, `CHECK (code = upper(code) AND length(trim(code)) BETWEEN 3 AND 32)` |
| `description` | `TEXT` | NULL | — | — |
| `discount_type` | `TEXT` | NOT NULL | — | `CHECK (discount_type IN ('percentage', 'flat_paise'))` |
| `discount_value` | `INTEGER` | NOT NULL | — | `CHECK (discount_value > 0)` (bps for percentage, paise for flat) |
| `max_discount_paise` | `INTEGER` | NULL | — | `CHECK (max_discount_paise IS NULL OR max_discount_paise > 0)` |
| `min_order_paise` | `INTEGER` | NOT NULL | `0` | `CHECK (min_order_paise >= 0)` |
| `usage_limit` | `INTEGER` | NULL | — | `CHECK (usage_limit IS NULL OR usage_limit > 0)` |
| `usage_count` | `INTEGER` | NOT NULL | `0` | `CHECK (usage_count >= 0)` |
| `per_user_limit` | `INTEGER` | NOT NULL | `1` | `CHECK (per_user_limit > 0)` |
| `starts_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `ends_at` | `TIMESTAMPTZ` | NULL | — | — |
| `is_active` | `BOOLEAN` | NOT NULL | `true` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_coupons_updated_at` |

- **Check Constraints:** `chk_coupons_percentage_cap`, `chk_coupons_date_window`, `chk_coupons_usage_limit`.
- **Index:** `idx_coupons_active_window` on `(code, is_active, starts_at, ends_at)`.

---

### 2.11 `public.store_settings`
Singleton store policy row (`singleton_key = 'default'`).

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `singleton_key` | `TEXT` | NOT NULL | `'default'` | `UNIQUE`, `CHECK (singleton_key = 'default')` |
| `store_name` | `TEXT` | NOT NULL | `'Thuljaiah Stores'` | — |
| `flat_shipping_paise` | `INTEGER` | NOT NULL | `4900` | `CHECK (flat_shipping_paise >= 0)` |
| `free_shipping_threshold_paise` | `INTEGER` | NOT NULL | `49900` | `CHECK (free_shipping_threshold_paise >= 0)` |
| `cod_enabled` | `BOOLEAN` | NOT NULL | `true` | — |
| `cod_fee_paise` | `INTEGER` | NOT NULL | `0` | `CHECK (cod_fee_paise >= 0)` |
| `cod_max_order_paise` | `INTEGER` | NOT NULL | `500000` | `CHECK (cod_max_order_paise >= 0)` |
| `reservation_ttl_minutes` | `INTEGER` | NOT NULL | `15` | `CHECK (reservation_ttl_minutes BETWEEN 5 AND 60)` |
| `updated_by` | `UUID` | NULL | — | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_store_settings_updated_at` |

---

### 2.12 `public.orders`
Customer order header with server-computed totals and immutable shipping address snapshot.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `order_number` | `TEXT` | NOT NULL | `generate_order_number()` | `UNIQUE` |
| `user_id` | `UUID` | NOT NULL | — | `REFERENCES auth.users(id) ON DELETE RESTRICT` |
| `status` | `TEXT` | NOT NULL | — | `CHECK (status IN ('pending_payment', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'expired', 'refunded'))` |
| `payment_method` | `TEXT` | NOT NULL | — | `CHECK (payment_method IN ('razorpay', 'cod'))` |
| `payment_status` | `TEXT` | NOT NULL | — | `CHECK (payment_status IN ('pending', 'paid', 'cod_pending', 'failed', 'partially_refunded', 'refunded'))` |
| `subtotal_paise` | `BIGINT` | NOT NULL | — | `CHECK (subtotal_paise >= 0)` |
| `discount_paise` | `BIGINT` | NOT NULL | `0` | `CHECK (discount_paise >= 0 AND discount_paise <= subtotal_paise)` |
| `shipping_paise` | `BIGINT` | NOT NULL | `0` | `CHECK (shipping_paise >= 0)` |
| `cod_fee_paise` | `BIGINT` | NOT NULL | `0` | `CHECK (cod_fee_paise >= 0)` |
| `tax_included_paise` | `BIGINT` | NOT NULL | `0` | `CHECK (tax_included_paise >= 0)` |
| `total_paise` | `BIGINT` | NOT NULL | — | `CHECK (total_paise >= 0)` |
| `currency` | `TEXT` | NOT NULL | `'INR'` | `CHECK (currency = 'INR')` |
| `coupon_id` | `UUID` | NULL | — | `REFERENCES public.coupons(id) ON DELETE SET NULL` |
| `coupon_code` | `TEXT` | NULL | — | — |
| `shipping_address_snapshot` | `JSONB` | NOT NULL | — | — |
| `total_weight_grams` | `INTEGER` | NOT NULL | `0` | `CHECK (total_weight_grams >= 0)` |
| `customer_notes` | `TEXT` | NULL | — | — |
| `tracking_carrier` | `TEXT` | NULL | — | — |
| `tracking_number` | `TEXT` | NULL | — | — |
| `idempotency_key` | `TEXT` | NULL | — | `UNIQUE` |
| `reservation_expires_at` | `TIMESTAMPTZ` | NULL | — | — |
| `confirmed_at` | `TIMESTAMPTZ` | NULL | — | — |
| `shipped_at` | `TIMESTAMPTZ` | NULL | — | — |
| `delivered_at` | `TIMESTAMPTZ` | NULL | — | — |
| `cancelled_at` | `TIMESTAMPTZ` | NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_orders_updated_at` |

- **Check Constraint:** `chk_orders_total_math` (`total_paise = subtotal_paise - discount_paise + shipping_paise + cod_fee_paise`).
- **Indexes:** `idx_orders_user_created` `(user_id, created_at DESC)`, `idx_orders_status_created` `(status, created_at DESC)`, `idx_orders_pending_expiry` `(reservation_expires_at) WHERE status = 'pending_payment'`.

---

### 2.13 `public.order_items`
Immutable line-item snapshots preserving historical product title, SKU, GST/HSN, weight, and pricing.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `order_id` | `UUID` | NOT NULL | — | `REFERENCES public.orders(id) ON DELETE CASCADE` |
| `product_id` | `UUID` | NULL | — | `REFERENCES public.products(id) ON DELETE SET NULL` |
| `variant_id` | `UUID` | NULL | — | `REFERENCES public.product_variants(id) ON DELETE SET NULL` |
| `product_name` | `TEXT` | NOT NULL | — | — |
| `variant_title` | `TEXT` | NOT NULL | — | — |
| `sku` | `TEXT` | NOT NULL | — | — |
| `hsn_code` | `TEXT` | NULL | — | — |
| `gst_rate_bps` | `INTEGER` | NOT NULL | `0` | `CHECK (gst_rate_bps >= 0 AND gst_rate_bps <= 2800)` |
| `weight_grams` | `INTEGER` | NULL | — | `CHECK (weight_grams IS NULL OR weight_grams > 0)` |
| `image_url` | `TEXT` | NULL | — | — |
| `quantity` | `INTEGER` | NOT NULL | — | `CHECK (quantity > 0)` |
| `unit_mrp_paise` | `INTEGER` | NOT NULL | — | `CHECK (unit_mrp_paise > 0)` |
| `unit_price_paise` | `INTEGER` | NOT NULL | — | `CHECK (unit_price_paise > 0)` |
| `line_total_paise` | `BIGINT` | NOT NULL | — | `CHECK (line_total_paise > 0)` |
| `tax_included_paise` | `BIGINT` | NOT NULL | `0` | `CHECK (tax_included_paise >= 0)` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

- **Check Constraint:** `chk_order_items_line_math` (`line_total_paise = unit_price_paise::BIGINT * quantity`).
- **Index:** `idx_order_items_order_id` on `(order_id)`.

---

### 2.14 `public.inventory_movements`
Immutable append-only stock movement ledger.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `variant_id` | `UUID` | NOT NULL | — | `REFERENCES public.product_variants(id) ON DELETE RESTRICT` |
| `order_id` | `UUID` | NULL | — | `REFERENCES public.orders(id) ON DELETE SET NULL` |
| `movement_type` | `TEXT` | NOT NULL | — | `CHECK (movement_type IN ('restock', 'adjustment', 'reserve', 'release', 'deduct', 'return'))` |
| `qty_delta` | `INTEGER` | NOT NULL | — | `CHECK (qty_delta <> 0)` |
| `stock_after` | `INTEGER` | NOT NULL | — | `CHECK (stock_after >= 0)` |
| `reserved_after` | `INTEGER` | NOT NULL | — | `CHECK (reserved_after >= 0)` |
| `reason` | `TEXT` | NULL | — | — |
| `created_by` | `UUID` | NULL | — | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

- **Indexes:** `idx_inventory_movements_variant_created` `(variant_id, created_at DESC)`, `idx_inventory_movements_order_id` `(order_id) WHERE order_id IS NOT NULL`.

---

### 2.15 `public.payments`
Supports **multiple payment attempts per order** via `(order_id, attempt_number)`.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `order_id` | `UUID` | NOT NULL | — | `REFERENCES public.orders(id) ON DELETE RESTRICT` |
| `attempt_number` | `INTEGER` | NOT NULL | `1` | `CHECK (attempt_number > 0)` |
| `provider` | `TEXT` | NOT NULL | — | `CHECK (provider IN ('razorpay', 'cod'))` |
| `status` | `TEXT` | NOT NULL | — | `CHECK (status IN ('created', 'authorized', 'captured', 'failed', 'cod_pending', 'cod_collected'))` |
| `amount_paise` | `BIGINT` | NOT NULL | — | `CHECK (amount_paise >= 0)` |
| `currency` | `TEXT` | NOT NULL | `'INR'` | `CHECK (currency = 'INR')` |
| `razorpay_order_id` | `TEXT` | NULL | — | `UNIQUE` |
| `razorpay_payment_id` | `TEXT` | NULL | — | `UNIQUE` |
| `razorpay_signature` | `TEXT` | NULL | — | — |
| `method_detail` | `TEXT` | NULL | — | — |
| `failure_code` | `TEXT` | NULL | — | — |
| `failure_reason` | `TEXT` | NULL | — | — |
| `raw_metadata` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `paid_at` | `TIMESTAMPTZ` | NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_payments_updated_at` |

- **Unique Constraint:** `uq_payments_order_attempt` on `(order_id, attempt_number)`.
- **Index:** `idx_payments_order_attempt` on `(order_id, attempt_number DESC)`.

---

### 2.16 `public.refunds`
Full or partial refunds linked to captured payments.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `order_id` | `UUID` | NOT NULL | — | `REFERENCES public.orders(id) ON DELETE RESTRICT` |
| `payment_id` | `UUID` | NOT NULL | — | `REFERENCES public.payments(id) ON DELETE RESTRICT` |
| `amount_paise` | `BIGINT` | NOT NULL | — | `CHECK (amount_paise > 0)` |
| `status` | `TEXT` | NOT NULL | — | `CHECK (status IN ('pending', 'processed', 'failed'))` |
| `razorpay_refund_id` | `TEXT` | NULL | — | `UNIQUE` |
| `reason` | `TEXT` | NOT NULL | — | `CHECK (length(trim(reason)) >= 3)` |
| `restock_items` | `BOOLEAN` | NOT NULL | `false` | — |
| `initiated_by` | `UUID` | NULL | — | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `processed_at` | `TIMESTAMPTZ` | NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_refunds_updated_at` |

- **Indexes:** `idx_refunds_order_id` on `(order_id)`, `idx_refunds_payment_id` on `(payment_id)`.

---

### 2.17 `public.shipments`
Supports Phase 1 manual dispatch tracking (`provider = 'manual'`) and future third-party courier API integration (`awb_code`, `external_shipment_id`, `shipping_label_url`, `provider_payload`).

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `order_id` | `UUID` | NOT NULL | — | `REFERENCES public.orders(id) ON DELETE CASCADE` |
| `provider` | `TEXT` | NOT NULL | `'manual'` | — |
| `carrier_name` | `TEXT` | NULL | — | — |
| `tracking_number` | `TEXT` | NULL | — | — |
| `tracking_url` | `TEXT` | NULL | — | — |
| `awb_code` | `TEXT` | NULL | — | — |
| `external_shipment_id` | `TEXT` | NULL | — | — |
| `status` | `TEXT` | NOT NULL | `'pending'` | `CHECK (status IN ('pending', 'label_created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'rto', 'cancelled'))` |
| `weight_grams` | `INTEGER` | NULL | — | `CHECK (weight_grams IS NULL OR weight_grams > 0)` |
| `dimensions_cm` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `shipping_label_url` | `TEXT` | NULL | — | — |
| `provider_payload` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `dispatched_at` | `TIMESTAMPTZ` | NULL | — | — |
| `delivered_at` | `TIMESTAMPTZ` | NULL | — | — |
| `created_by` | `UUID` | NULL | — | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | Maintained by `trg_shipments_updated_at` |

- **Indexes:** `idx_shipments_order_id` on `(order_id)`, `idx_shipments_tracking_number` on `(tracking_number) WHERE tracking_number IS NOT NULL`.

---

### 2.18 `public.order_status_history`
Immutable timeline of order status transitions.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `order_id` | `UUID` | NOT NULL | — | `REFERENCES public.orders(id) ON DELETE CASCADE` |
| `from_status` | `TEXT` | NULL | — | — |
| `to_status` | `TEXT` | NOT NULL | — | — |
| `note` | `TEXT` | NULL | — | — |
| `changed_by` | `UUID` | NULL | — | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

- **Index:** `idx_order_status_history_order_created` on `(order_id, created_at ASC)`.

---

### 2.19 `public.audit_logs`
Security & admin compliance audit log.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `actor_id` | `UUID` | NULL | — | `REFERENCES auth.users(id) ON DELETE SET NULL` |
| `actor_role` | `TEXT` | NULL | — | — |
| `action` | `TEXT` | NOT NULL | — | — |
| `entity_type` | `TEXT` | NOT NULL | — | — |
| `entity_id` | `UUID` | NULL | — | — |
| `old_values` | `JSONB` | NULL | — | — |
| `new_values` | `JSONB` | NULL | — | — |
| `ip_address` | `TEXT` | NULL | — | — |
| `user_agent` | `TEXT` | NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

- **Indexes:** `idx_audit_logs_entity_created` `(entity_type, entity_id, created_at DESC)`, `idx_audit_logs_actor_created` `(actor_id, created_at DESC)`.

---

### 2.20 `public.payment_webhook_events`
Idempotent webhook deduplication store.

| Column | Type | Null | Default | Constraints / References |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |
| `provider` | `TEXT` | NOT NULL | `'razorpay'` | — |
| `event_id` | `TEXT` | NOT NULL | — | `UNIQUE` |
| `event_type` | `TEXT` | NOT NULL | — | — |
| `payload` | `JSONB` | NOT NULL | — | — |
| `processing_status` | `TEXT` | NOT NULL | `'received'` | `CHECK (processing_status IN ('received', 'processed', 'ignored', 'failed'))` |
| `error_message` | `TEXT` | NULL | — | — |
| `processed_at` | `TIMESTAMPTZ` | NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

- **Index:** `idx_webhook_events_type_created` on `(event_type, created_at DESC)`.

---

## 3. Security, RLS & Transactional Function Summary

1. **RLS & Privilege Hardening:**
   - RLS is enabled on all 21 public tables and on `storage.objects` for `product-images` and `category-images`.
   - `INSERT`, `UPDATE`, and `DELETE` on `user_roles`, `inventory_movements`, `audit_logs`, `payment_webhook_events`, `order_items`, `payments`, and `refunds` are explicitly revoked from `anon` and `authenticated`.
   - `handle_new_user()` only ever inserts `'customer'` into `user_roles`; admin promotion requires direct DB/CLI intervention.
2. **Server-Authoritative Transactional RPCs (`SET search_path = public, pg_temp`):**
   - `create_checkout_order`: Locks `inventory` rows ordered by `variant_id ASC FOR UPDATE`, computes all prices/GST/discounts/shipping/COD fees from DB tables, supports idempotency keys, and atomically reserves (Razorpay) or deducts (COD) stock.
   - `create_payment_retry_attempt`: Enables multiple payment attempts per `pending_payment` order within the active reservation window.
   - `confirm_razorpay_payment`: Idempotently converts reserved stock to deducted stock and handles late webhooks safely.
   - `mark_razorpay_payment_failed`: Marks failed attempts without prematurely cancelling active holds.
   - `release_expired_reservations`: Uses `FOR UPDATE SKIP LOCKED` to release expired holds cleanly.
   - `cancel_order`, `adjust_inventory`, `admin_update_order_status`, `merge_guest_cart`, `set_default_address`.
