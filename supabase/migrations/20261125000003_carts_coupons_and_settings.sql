-- ============================================================================
-- Migration 003: Carts, Cart Items, Coupons & Store Settings
-- ============================================================================

-- 1. Carts (Supports both authenticated users and guest cookie sessions)
CREATE TABLE public.carts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  guest_token TEXT UNIQUE,
  coupon_code TEXT,
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_carts_owner CHECK (
    (user_id IS NOT NULL AND guest_token IS NULL) OR
    (user_id IS NULL AND guest_token IS NOT NULL)
  )
);

CREATE TRIGGER trg_carts_updated_at
  BEFORE UPDATE ON public.carts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Cart Items
CREATE TABLE public.cart_items (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id    UUID NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  quantity   INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 99),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_cart_items_cart_variant UNIQUE (cart_id, variant_id)
);

CREATE TRIGGER trg_cart_items_updated_at
  BEFORE UPDATE ON public.cart_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Coupons
CREATE TABLE public.coupons (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code               TEXT NOT NULL UNIQUE CHECK (code = upper(code) AND length(trim(code)) BETWEEN 3 AND 32),
  description        TEXT,
  discount_type      TEXT NOT NULL CHECK (discount_type IN ('percentage', 'flat_paise')),
  discount_value     INTEGER NOT NULL CHECK (discount_value > 0),
  max_discount_paise INTEGER CHECK (max_discount_paise IS NULL OR max_discount_paise > 0),
  min_order_paise    INTEGER NOT NULL DEFAULT 0 CHECK (min_order_paise >= 0),
  usage_limit        INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  usage_count        INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  per_user_limit     INTEGER NOT NULL DEFAULT 1 CHECK (per_user_limit > 0),
  starts_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at            TIMESTAMPTZ,
  is_active          BOOLEAN NOT NULL DEFAULT true,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_coupons_percentage_cap CHECK (discount_type <> 'percentage' OR discount_value <= 10000),
  CONSTRAINT chk_coupons_date_window CHECK (ends_at IS NULL OR ends_at > starts_at),
  CONSTRAINT chk_coupons_usage_limit CHECK (usage_limit IS NULL OR usage_count <= usage_limit)
);

CREATE TRIGGER trg_coupons_updated_at
  BEFORE UPDATE ON public.coupons
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4. Store Settings (Singleton configuration row)
CREATE TABLE public.store_settings (
  id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton_key                TEXT NOT NULL UNIQUE DEFAULT 'default' CHECK (singleton_key = 'default'),
  store_name                   TEXT NOT NULL DEFAULT 'Thuljaiah Stores',
  flat_shipping_paise          INTEGER NOT NULL DEFAULT 4900 CHECK (flat_shipping_paise >= 0),
  free_shipping_threshold_paise INTEGER NOT NULL DEFAULT 49900 CHECK (free_shipping_threshold_paise >= 0),
  cod_enabled                  BOOLEAN NOT NULL DEFAULT true,
  cod_fee_paise                INTEGER NOT NULL DEFAULT 0 CHECK (cod_fee_paise >= 0),
  cod_max_order_paise          INTEGER NOT NULL DEFAULT 500000 CHECK (cod_max_order_paise >= 0),
  reservation_ttl_minutes      INTEGER NOT NULL DEFAULT 15 CHECK (reservation_ttl_minutes BETWEEN 5 AND 60),
  updated_by                   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_store_settings_updated_at
  BEFORE UPDATE ON public.store_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.store_settings (singleton_key)
VALUES ('default')
ON CONFLICT (singleton_key) DO NOTHING;
