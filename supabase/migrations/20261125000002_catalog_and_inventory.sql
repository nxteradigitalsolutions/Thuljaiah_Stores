-- ============================================================================
-- Migration 002: Catalogue (Categories, Products, Variants, Images) & Inventory
-- Monetary Values: INTEGER / BIGINT in Paise (1 INR = 100 Paise)
-- Tax Rates: INTEGER in Basis Points (e.g. 500 = 5.00% GST)
-- ============================================================================

-- 1. Categories (Hierarchical: Puja, Kirana, Ayurvedic + subcategories)
CREATE TABLE public.categories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id   UUID REFERENCES public.categories(id) ON DELETE RESTRICT,
  name        TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
  slug        TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description TEXT,
  image_url   TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_categories_no_self_parent CHECK (parent_id IS NULL OR id <> parent_id)
);

CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Products
CREATE TABLE public.products (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id       UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  name              TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 200),
  slug              TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  short_description TEXT,
  description       TEXT,
  brand             TEXT,
  hsn_code          TEXT CHECK (hsn_code IS NULL OR hsn_code ~ '^[0-9]{4,8}$'),
  gst_rate_bps      INTEGER NOT NULL DEFAULT 0 CHECK (gst_rate_bps >= 0 AND gst_rate_bps <= 2800),
  is_featured       BOOLEAN NOT NULL DEFAULT false,
  is_active         BOOLEAN NOT NULL DEFAULT true,
  attributes        JSONB NOT NULL DEFAULT '{}'::jsonb,
  search_vector     TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(brand, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(short_description, '')), 'C')
  ) STORED,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Product Variants (Sellable SKUs; dimensions & weight ready for delivery integration)
CREATE TABLE public.product_variants (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id   UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku          TEXT NOT NULL UNIQUE CHECK (length(trim(sku)) BETWEEN 2 AND 64),
  title        TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  mrp_paise    INTEGER NOT NULL CHECK (mrp_paise > 0),
  price_paise  INTEGER NOT NULL CHECK (price_paise > 0 AND price_paise <= mrp_paise),
  weight_grams INTEGER CHECK (weight_grams IS NULL OR weight_grams > 0),
  length_cm    INTEGER CHECK (length_cm IS NULL OR length_cm > 0),
  width_cm     INTEGER CHECK (width_cm IS NULL OR width_cm > 0),
  height_cm    INTEGER CHECK (height_cm IS NULL OR height_cm > 0),
  barcode      TEXT,
  is_default   BOOLEAN NOT NULL DEFAULT false,
  is_active    BOOLEAN NOT NULL DEFAULT true,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_product_variants_updated_at
  BEFORE UPDATE ON public.product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4. Product Images (Backed by Supabase Storage)
CREATE TABLE public.product_images (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id   UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id   UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  storage_path TEXT NOT NULL,
  url          TEXT NOT NULL,
  alt_text     TEXT NOT NULL DEFAULT '',
  sort_order   INTEGER NOT NULL DEFAULT 0,
  is_primary   BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Inventory (1:1 per sellable variant)
CREATE TABLE public.inventory (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id          UUID NOT NULL UNIQUE REFERENCES public.product_variants(id) ON DELETE CASCADE,
  stock_qty           INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  reserved_qty        INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0 AND reserved_qty <= stock_qty),
  available_qty       INTEGER GENERATED ALWAYS AS (stock_qty - reserved_qty) STORED,
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_inventory_updated_at
  BEFORE UPDATE ON public.inventory
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Auto-create an inventory row whenever a new variant is created
CREATE OR REPLACE FUNCTION public.create_inventory_for_new_variant()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.inventory (variant_id, stock_qty, reserved_qty)
  VALUES (NEW.id, 0, 0)
  ON CONFLICT (variant_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_product_variants_create_inventory
  AFTER INSERT ON public.product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.create_inventory_for_new_variant();
