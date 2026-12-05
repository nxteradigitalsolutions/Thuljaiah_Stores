-- ============================================================================
-- Migration 004: Orders, Snapshots, Payments, Refunds, Shipments & Audit Logs
-- ============================================================================

-- 1. Order Number Sequence & Generator
CREATE SEQUENCE IF NOT EXISTS public.order_number_seq START WITH 1 INCREMENT BY 1;

CREATE OR REPLACE FUNCTION public.generate_order_number()
RETURNS TEXT
LANGUAGE sql
SET search_path = public, pg_temp
AS $$
  SELECT 'TS-' || to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD') || '-' ||
         lpad(nextval('public.order_number_seq')::TEXT, 4, '0');
$$;

-- 2. Orders
CREATE TABLE public.orders (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number              TEXT NOT NULL UNIQUE DEFAULT public.generate_order_number(),
  user_id                   UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  status                    TEXT NOT NULL CHECK (
    status IN ('pending_payment', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'expired', 'refunded')
  ),
  payment_method            TEXT NOT NULL CHECK (payment_method IN ('razorpay', 'cod')),
  payment_status            TEXT NOT NULL CHECK (
    payment_status IN ('pending', 'paid', 'cod_pending', 'failed', 'partially_refunded', 'refunded')
  ),
  subtotal_paise            BIGINT NOT NULL CHECK (subtotal_paise >= 0),
  discount_paise            BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0 AND discount_paise <= subtotal_paise),
  shipping_paise            BIGINT NOT NULL DEFAULT 0 CHECK (shipping_paise >= 0),
  cod_fee_paise             BIGINT NOT NULL DEFAULT 0 CHECK (cod_fee_paise >= 0),
  tax_included_paise        BIGINT NOT NULL DEFAULT 0 CHECK (tax_included_paise >= 0),
  total_paise               BIGINT NOT NULL CHECK (total_paise >= 0),
  currency                  TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  coupon_id                 UUID REFERENCES public.coupons(id) ON DELETE SET NULL,
  coupon_code               TEXT,
  shipping_address_snapshot JSONB NOT NULL,
  total_weight_grams        INTEGER NOT NULL DEFAULT 0 CHECK (total_weight_grams >= 0),
  customer_notes            TEXT,
  tracking_carrier          TEXT,
  tracking_number           TEXT,
  idempotency_key           TEXT UNIQUE,
  reservation_expires_at    TIMESTAMPTZ,
  confirmed_at              TIMESTAMPTZ,
  shipped_at                TIMESTAMPTZ,
  delivered_at              TIMESTAMPTZ,
  cancelled_at              TIMESTAMPTZ,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_orders_total_math CHECK (
    total_paise = (subtotal_paise - discount_paise + shipping_paise + cod_fee_paise)
  )
);

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Order Items (Immutable Historical Snapshots)
CREATE TABLE public.order_items (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id           UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id         UUID REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id         UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_name       TEXT NOT NULL,
  variant_title      TEXT NOT NULL,
  sku                TEXT NOT NULL,
  hsn_code           TEXT,
  gst_rate_bps       INTEGER NOT NULL DEFAULT 0 CHECK (gst_rate_bps >= 0 AND gst_rate_bps <= 2800),
  weight_grams       INTEGER CHECK (weight_grams IS NULL OR weight_grams > 0),
  image_url          TEXT,
  quantity           INTEGER NOT NULL CHECK (quantity > 0),
  unit_mrp_paise     INTEGER NOT NULL CHECK (unit_mrp_paise > 0),
  unit_price_paise   INTEGER NOT NULL CHECK (unit_price_paise > 0),
  line_total_paise   BIGINT NOT NULL CHECK (line_total_paise > 0),
  tax_included_paise BIGINT NOT NULL DEFAULT 0 CHECK (tax_included_paise >= 0),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_order_items_line_math CHECK (
    line_total_paise = (unit_price_paise::BIGINT * quantity)
  )
);

-- 4. Inventory Movements (Immutable Stock Ledger)
CREATE TABLE public.inventory_movements (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id     UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  order_id       UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  movement_type  TEXT NOT NULL CHECK (
    movement_type IN ('restock', 'adjustment', 'reserve', 'release', 'deduct', 'return')
  ),
  qty_delta      INTEGER NOT NULL CHECK (qty_delta <> 0),
  stock_after    INTEGER NOT NULL CHECK (stock_after >= 0),
  reserved_after INTEGER NOT NULL CHECK (reserved_after >= 0),
  reason         TEXT,
  created_by     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Payments (Supports multiple payment attempts per order)
CREATE TABLE public.payments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id            UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  attempt_number      INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number > 0),
  provider            TEXT NOT NULL CHECK (provider IN ('razorpay', 'cod')),
  status              TEXT NOT NULL CHECK (
    status IN ('created', 'authorized', 'captured', 'failed', 'cod_pending', 'cod_collected')
  ),
  amount_paise        BIGINT NOT NULL CHECK (amount_paise >= 0),
  currency            TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  razorpay_order_id   TEXT UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  razorpay_signature  TEXT,
  method_detail       TEXT,
  failure_code        TEXT,
  failure_reason      TEXT,
  raw_metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
  paid_at             TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_payments_order_attempt UNIQUE (order_id, attempt_number)
);

CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Refunds
CREATE TABLE public.refunds (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id           UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  payment_id         UUID NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  amount_paise       BIGINT NOT NULL CHECK (amount_paise > 0),
  status             TEXT NOT NULL CHECK (status IN ('pending', 'processed', 'failed')),
  razorpay_refund_id TEXT UNIQUE,
  reason             TEXT NOT NULL CHECK (length(trim(reason)) >= 3),
  restock_items      BOOLEAN NOT NULL DEFAULT false,
  initiated_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  processed_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_refunds_updated_at
  BEFORE UPDATE ON public.refunds
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 7. Shipments (Phase 1 manual tracking + future courier API integration ready)
CREATE TABLE public.shipments (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id             UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  provider             TEXT NOT NULL DEFAULT 'manual',
  carrier_name         TEXT,
  tracking_number      TEXT,
  tracking_url         TEXT,
  awb_code             TEXT,
  external_shipment_id TEXT,
  status               TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'label_created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'rto', 'cancelled')
  ),
  weight_grams         INTEGER CHECK (weight_grams IS NULL OR weight_grams > 0),
  dimensions_cm        JSONB NOT NULL DEFAULT '{}'::jsonb,
  shipping_label_url   TEXT,
  provider_payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
  dispatched_at        TIMESTAMPTZ,
  delivered_at         TIMESTAMPTZ,
  created_by           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_shipments_updated_at
  BEFORE UPDATE ON public.shipments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 8. Order Status History
CREATE TABLE public.order_status_history (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status   TEXT NOT NULL,
  note        TEXT,
  changed_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Audit Logs
CREATE TABLE public.audit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role  TEXT,
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   UUID,
  old_values  JSONB,
  new_values  JSONB,
  ip_address  TEXT,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Payment Webhook Events (Idempotent deduplication)
CREATE TABLE public.payment_webhook_events (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider          TEXT NOT NULL DEFAULT 'razorpay',
  event_id          TEXT NOT NULL UNIQUE,
  event_type        TEXT NOT NULL,
  payload           JSONB NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'received' CHECK (processing_status IN ('received', 'processed', 'ignored', 'failed')),
  error_message     TEXT,
  processed_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
