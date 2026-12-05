-- ============================================================================
-- Migration 005: Indexes, Row Level Security (RLS), Grants & Storage Policies
-- ============================================================================

-- ============================================================================
-- 1. INDEXES
-- ============================================================================

-- Addresses
CREATE UNIQUE INDEX idx_addresses_one_default_per_user
  ON public.addresses (user_id)
  WHERE is_default = true;
CREATE INDEX idx_addresses_user_id ON public.addresses (user_id);

-- User Roles
CREATE INDEX idx_user_roles_user_id ON public.user_roles (user_id);

-- Categories
CREATE INDEX idx_categories_parent_sort
  ON public.categories (parent_id, sort_order)
  WHERE is_active = true;

-- Products
CREATE INDEX idx_products_category_active_featured
  ON public.products (category_id, is_active, is_featured, created_at DESC);
CREATE INDEX idx_products_search_vector
  ON public.products USING GIN (search_vector);
CREATE INDEX idx_products_name_trgm
  ON public.products USING GIN (name gin_trgm_ops);

-- Product Variants
CREATE UNIQUE INDEX idx_variants_one_default_per_product
  ON public.product_variants (product_id)
  WHERE is_default = true;
CREATE INDEX idx_product_variants_product_active_price
  ON public.product_variants (product_id, is_active, price_paise);

-- Product Images
CREATE UNIQUE INDEX idx_images_one_primary_per_product
  ON public.product_images (product_id)
  WHERE is_primary = true;
CREATE INDEX idx_product_images_product_sort
  ON public.product_images (product_id, sort_order);

-- Inventory
CREATE INDEX idx_inventory_low_stock
  ON public.inventory (variant_id)
  WHERE available_qty <= low_stock_threshold;

-- Carts & Cart Items
CREATE UNIQUE INDEX idx_carts_one_per_user
  ON public.carts (user_id)
  WHERE user_id IS NOT NULL;
CREATE INDEX idx_carts_guest_expires
  ON public.carts (expires_at)
  WHERE guest_token IS NOT NULL;
CREATE INDEX idx_cart_items_cart_id
  ON public.cart_items (cart_id);

-- Coupons
CREATE INDEX idx_coupons_active_window
  ON public.coupons (code, is_active, starts_at, ends_at);

-- Orders & Order Items
CREATE INDEX idx_orders_user_created
  ON public.orders (user_id, created_at DESC);
CREATE INDEX idx_orders_status_created
  ON public.orders (status, created_at DESC);
CREATE INDEX idx_orders_pending_expiry
  ON public.orders (reservation_expires_at)
  WHERE status = 'pending_payment';
CREATE INDEX idx_order_items_order_id
  ON public.order_items (order_id);

-- Inventory Movements
CREATE INDEX idx_inventory_movements_variant_created
  ON public.inventory_movements (variant_id, created_at DESC);
CREATE INDEX idx_inventory_movements_order_id
  ON public.inventory_movements (order_id)
  WHERE order_id IS NOT NULL;

-- Payments & Refunds
CREATE INDEX idx_payments_order_attempt
  ON public.payments (order_id, attempt_number DESC);
CREATE INDEX idx_refunds_order_id
  ON public.refunds (order_id);
CREATE INDEX idx_refunds_payment_id
  ON public.refunds (payment_id);

-- Shipments
CREATE INDEX idx_shipments_order_id
  ON public.shipments (order_id);
CREATE INDEX idx_shipments_tracking_number
  ON public.shipments (tracking_number)
  WHERE tracking_number IS NOT NULL;

-- Order Status History & Audit Logs
CREATE INDEX idx_order_status_history_order_created
  ON public.order_status_history (order_id, created_at ASC);
CREATE INDEX idx_audit_logs_entity_created
  ON public.audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_logs_actor_created
  ON public.audit_logs (actor_id, created_at DESC);

-- Webhook Events
CREATE INDEX idx_webhook_events_type_created
  ON public.payment_webhook_events (event_type, created_at DESC);

-- ============================================================================
-- 2. ENABLE ROW LEVEL SECURITY ON ALL PUBLIC TABLES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

-- Explicit privilege revocation to prevent unauthorized writes even if misconfigured
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.inventory_movements FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.payment_webhook_events FROM anon, authenticated;
REVOKE INSERT, DELETE ON public.orders FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.order_items FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.payments FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.refunds FROM anon, authenticated;

-- ============================================================================
-- 3. RLS POLICIES
-- ============================================================================

-- 3.1 profiles
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 3.2 user_roles (Read-only for self/admin; ZERO client write policies)
CREATE POLICY "Users can view own roles and admins view all"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- 3.3 addresses (Customer ownership + admin read)
CREATE POLICY "Customers manage own addresses"
  ON public.addresses FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins can view all addresses"
  ON public.addresses FOR SELECT TO authenticated
  USING (public.is_admin());

-- 3.4 categories
CREATE POLICY "Public reads active categories"
  ON public.categories FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_admin());

CREATE POLICY "Admins manage categories"
  ON public.categories FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.5 products
CREATE POLICY "Public reads active products"
  ON public.products FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_admin());

CREATE POLICY "Admins manage products"
  ON public.products FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.6 product_variants
CREATE POLICY "Public reads active variants of active products"
  ON public.product_variants FOR SELECT TO anon, authenticated
  USING (
    public.is_admin() OR (
      is_active = true AND EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = product_variants.product_id AND p.is_active = true
      )
    )
  );

CREATE POLICY "Admins manage product variants"
  ON public.product_variants FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.7 product_images
CREATE POLICY "Public reads images of active products"
  ON public.product_images FOR SELECT TO anon, authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_images.product_id AND p.is_active = true
    )
  );

CREATE POLICY "Admins manage product images"
  ON public.product_images FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.8 inventory (Public reads stock availability; admins adjust via RPC)
CREATE POLICY "Public reads inventory availability"
  ON public.inventory FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Admins update inventory settings"
  ON public.inventory FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.9 carts & cart_items (Customer owns own cart; guest carts use server-only service role)
CREATE POLICY "Customers manage own cart"
  ON public.carts FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Customers manage own cart items"
  ON public.cart_items FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_items.cart_id AND c.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_items.cart_id AND c.user_id = auth.uid()
    )
  );

-- 3.10 coupons (Admin CRUD; customers validate via Server Action / Checkout RPC)
CREATE POLICY "Admins manage coupons"
  ON public.coupons FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.11 store_settings (Public read for shipping/COD rules; admin update)
CREATE POLICY "Public reads store settings"
  ON public.store_settings FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Admins update store settings"
  ON public.store_settings FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.12 orders (Customers read own; writes strictly via RPCs/admin)
CREATE POLICY "Customers read own orders and admins read all"
  ON public.orders FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Admins update orders"
  ON public.orders FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.13 order_items
CREATE POLICY "Customers read own order items and admins read all"
  ON public.order_items FOR SELECT TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id AND o.user_id = auth.uid()
    )
  );

-- 3.14 payments
CREATE POLICY "Customers read own payments and admins read all"
  ON public.payments FOR SELECT TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = payments.order_id AND o.user_id = auth.uid()
    )
  );

-- 3.15 refunds
CREATE POLICY "Customers read own refunds and admins read all"
  ON public.refunds FOR SELECT TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = refunds.order_id AND o.user_id = auth.uid()
    )
  );

-- 3.16 shipments
CREATE POLICY "Customers read own shipments and admins read all"
  ON public.shipments FOR SELECT TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = shipments.order_id AND o.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins manage shipments"
  ON public.shipments FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.17 order_status_history
CREATE POLICY "Customers read own order status history and admins read all"
  ON public.order_status_history FOR SELECT TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_status_history.order_id AND o.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins insert order status history"
  ON public.order_status_history FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- 3.18 inventory_movements, audit_logs, payment_webhook_events (Admin read-only)
CREATE POLICY "Admins read inventory movements"
  ON public.inventory_movements FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins read audit logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins read payment webhook events"
  ON public.payment_webhook_events FOR SELECT TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 4. SUPABASE STORAGE BUCKETS & POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('product-images', 'product-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('category-images', 'category-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read store images"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id IN ('product-images', 'category-images'));

CREATE POLICY "Admins upload store images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('product-images', 'category-images') AND public.is_admin());

CREATE POLICY "Admins update store images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id IN ('product-images', 'category-images') AND public.is_admin())
  WITH CHECK (bucket_id IN ('product-images', 'category-images') AND public.is_admin());

CREATE POLICY "Admins delete store images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id IN ('product-images', 'category-images') AND public.is_admin());
