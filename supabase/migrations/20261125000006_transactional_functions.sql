-- ============================================================================
-- Migration 006: Transactional Checkout, Stock Reservation & Admin RPCs
-- All SECURITY DEFINER functions pin search_path = public, pg_temp
-- ============================================================================

-- 1. Set Default Address Atomically
CREATE OR REPLACE FUNCTION public.set_default_address(p_address_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Authentication required';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.addresses WHERE id = p_address_id AND user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'NOT_FOUND: Address not found';
  END IF;

  UPDATE public.addresses
  SET is_default = false
  WHERE user_id = v_user_id AND is_default = true;

  UPDATE public.addresses
  SET is_default = true
  WHERE id = p_address_id AND user_id = v_user_id;
END;
$$;

-- 2. Merge Guest Cart into Authenticated User Cart Atomically
CREATE OR REPLACE FUNCTION public.merge_guest_cart(p_guest_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id       UUID := auth.uid();
  v_guest_cart_id UUID;
  v_guest_coupon  TEXT;
  v_user_cart_id  UUID;
  v_item          RECORD;
  v_existing_qty  INTEGER;
  v_target_qty    INTEGER;
  v_adjusted      JSONB := '[]'::jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Authentication required';
  END IF;

  IF p_guest_token IS NULL OR length(trim(p_guest_token)) = 0 THEN
    RETURN jsonb_build_object('merged', false, 'adjusted_items', v_adjusted);
  END IF;

  SELECT id, coupon_code
  INTO v_guest_cart_id, v_guest_coupon
  FROM public.carts
  WHERE guest_token = p_guest_token
  FOR UPDATE;

  IF v_guest_cart_id IS NULL THEN
    RETURN jsonb_build_object('merged', false, 'adjusted_items', v_adjusted);
  END IF;

  INSERT INTO public.carts (user_id)
  VALUES (v_user_id)
  ON CONFLICT (user_id) WHERE user_id IS NOT NULL DO NOTHING;

  SELECT id INTO v_user_cart_id
  FROM public.carts
  WHERE user_id = v_user_id
  FOR UPDATE;

  FOR v_item IN
    SELECT ci.variant_id, ci.quantity, inv.available_qty, pv.is_active AS variant_active, p.is_active AS product_active
    FROM public.cart_items ci
    JOIN public.product_variants pv ON pv.id = ci.variant_id
    JOIN public.products p ON p.id = pv.product_id
    JOIN public.inventory inv ON inv.variant_id = ci.variant_id
    WHERE ci.cart_id = v_guest_cart_id
    ORDER BY ci.variant_id ASC
  LOOP
    IF NOT (v_item.variant_active AND v_item.product_active) OR v_item.available_qty <= 0 THEN
      v_adjusted := v_adjusted || jsonb_build_object('variant_id', v_item.variant_id, 'reason', 'unavailable');
      CONTINUE;
    END IF;

    SELECT quantity INTO v_existing_qty
    FROM public.cart_items
    WHERE cart_id = v_user_cart_id AND variant_id = v_item.variant_id;

    v_existing_qty := COALESCE(v_existing_qty, 0);
    v_target_qty := LEAST(99, v_existing_qty + v_item.quantity, v_item.available_qty);

    IF v_target_qty < (v_existing_qty + v_item.quantity) THEN
      v_adjusted := v_adjusted || jsonb_build_object(
        'variant_id', v_item.variant_id,
        'requested', v_existing_qty + v_item.quantity,
        'applied', v_target_qty
      );
    END IF;

    IF v_target_qty > 0 THEN
      INSERT INTO public.cart_items (cart_id, variant_id, quantity)
      VALUES (v_user_cart_id, v_item.variant_id, v_target_qty)
      ON CONFLICT (cart_id, variant_id)
      DO UPDATE SET quantity = EXCLUDED.quantity;
    END IF;
  END LOOP;

  IF v_guest_coupon IS NOT NULL THEN
    UPDATE public.carts
    SET coupon_code = COALESCE(coupon_code, v_guest_coupon)
    WHERE id = v_user_cart_id;
  END IF;

  DELETE FROM public.carts WHERE id = v_guest_cart_id;

  RETURN jsonb_build_object('merged', true, 'adjusted_items', v_adjusted);
END;
$$;

-- 3. Safe Admin Inventory Adjustment
CREATE OR REPLACE FUNCTION public.adjust_inventory(
  p_variant_id    UUID,
  p_qty_delta     INTEGER,
  p_movement_type TEXT,
  p_reason        TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id  UUID := auth.uid();
  v_inv       RECORD;
  v_new_stock INTEGER;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN: Admin privileges required';
  END IF;

  IF p_movement_type NOT IN ('restock', 'adjustment', 'return') THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Invalid movement_type %', p_movement_type;
  END IF;

  IF p_qty_delta = 0 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: qty_delta cannot be zero';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Adjustment reason is required';
  END IF;

  SELECT id, stock_qty, reserved_qty
  INTO v_inv
  FROM public.inventory
  WHERE variant_id = p_variant_id
  FOR UPDATE;

  IF v_inv.id IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND: Inventory record not found';
  END IF;

  v_new_stock := v_inv.stock_qty + p_qty_delta;

  IF v_new_stock < 0 THEN
    RAISE EXCEPTION 'CONFLICT: Stock cannot drop below zero';
  END IF;

  IF v_new_stock < v_inv.reserved_qty THEN
    RAISE EXCEPTION 'CONFLICT: Cannot reduce stock below active reserved quantity (%)', v_inv.reserved_qty;
  END IF;

  UPDATE public.inventory
  SET stock_qty = v_new_stock
  WHERE id = v_inv.id;

  INSERT INTO public.inventory_movements (
    variant_id, movement_type, qty_delta, stock_after, reserved_after, reason, created_by
  )
  VALUES (
    p_variant_id, p_movement_type, p_qty_delta, v_new_stock, v_inv.reserved_qty, trim(p_reason), v_actor_id
  );

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, old_values, new_values
  )
  VALUES (
    v_actor_id,
    'admin',
    'inventory.adjust',
    'inventory',
    v_inv.id,
    jsonb_build_object('stock_qty', v_inv.stock_qty, 'reserved_qty', v_inv.reserved_qty),
    jsonb_build_object('stock_qty', v_new_stock, 'reserved_qty', v_inv.reserved_qty, 'reason', trim(p_reason))
  );

  RETURN jsonb_build_object(
    'variant_id', p_variant_id,
    'stock_qty', v_new_stock,
    'reserved_qty', v_inv.reserved_qty,
    'available_qty', v_new_stock - v_inv.reserved_qty
  );
END;
$$;

-- 4. Transactional Checkout Order Creation (Server-authoritative pricing & locking)
CREATE OR REPLACE FUNCTION public.create_checkout_order(
  p_address_id      UUID,
  p_payment_method  TEXT,
  p_coupon_code     TEXT DEFAULT NULL,
  p_customer_notes  TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id            UUID := auth.uid();
  v_existing_order     RECORD;
  v_address            RECORD;
  v_settings           RECORD;
  v_cart               RECORD;
  v_item               RECORD;
  v_coupon             RECORD;
  v_coupon_code_norm   TEXT;
  v_user_coupon_uses   INTEGER := 0;
  v_subtotal_paise     BIGINT := 0;
  v_discount_paise     BIGINT := 0;
  v_shipping_paise     BIGINT := 0;
  v_cod_fee_paise      BIGINT := 0;
  v_tax_included_paise BIGINT := 0;
  v_total_paise        BIGINT := 0;
  v_total_weight_grams INTEGER := 0;
  v_order_id           UUID;
  v_order_number       TEXT;
  v_order_status       TEXT;
  v_payment_status     TEXT;
  v_res_expires_at     TIMESTAMPTZ;
  v_confirmed_at       TIMESTAMPTZ;
  v_item_count         INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Authentication required';
  END IF;

  IF p_payment_method NOT IN ('razorpay', 'cod') THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Unsupported payment method';
  END IF;

  -- Idempotency check
  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT id, order_number, status, payment_method, payment_status, total_paise
    INTO v_existing_order
    FROM public.orders
    WHERE idempotency_key = p_idempotency_key
      AND user_id = v_user_id;

    IF v_existing_order.id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'idempotent_replay', true,
        'order_id', v_existing_order.id,
        'order_number', v_existing_order.order_number,
        'status', v_existing_order.status,
        'payment_method', v_existing_order.payment_method,
        'payment_status', v_existing_order.payment_status,
        'total_paise', v_existing_order.total_paise
      );
    END IF;
  END IF;

  -- Verify address ownership
  SELECT * INTO v_address
  FROM public.addresses
  WHERE id = p_address_id AND user_id = v_user_id;

  IF v_address.id IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND: Delivery address not found';
  END IF;

  -- Load store settings
  SELECT * INTO v_settings
  FROM public.store_settings
  WHERE singleton_key = 'default';

  IF p_payment_method = 'cod' AND NOT v_settings.cod_enabled THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Cash on Delivery is currently disabled';
  END IF;

  -- Load user cart
  SELECT * INTO v_cart
  FROM public.carts
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF v_cart.id IS NULL THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Shopping cart is empty';
  END IF;

  -- Lock inventory rows deterministically by variant_id ASC and validate stock/pricing
  FOR v_item IN
    SELECT
      ci.variant_id,
      ci.quantity,
      pv.product_id,
      pv.sku,
      pv.title AS variant_title,
      pv.mrp_paise,
      pv.price_paise,
      pv.weight_grams,
      pv.is_active AS variant_active,
      p.name AS product_name,
      p.hsn_code,
      p.gst_rate_bps,
      p.is_active AS product_active,
      inv.id AS inventory_id,
      inv.stock_qty,
      inv.reserved_qty,
      inv.available_qty,
      (
        SELECT pi.url FROM public.product_images pi
        WHERE pi.product_id = p.id
        ORDER BY pi.is_primary DESC, pi.sort_order ASC
        LIMIT 1
      ) AS image_url
    FROM public.cart_items ci
    JOIN public.product_variants pv ON pv.id = ci.variant_id
    JOIN public.products p ON p.id = pv.product_id
    JOIN public.inventory inv ON inv.variant_id = ci.variant_id
    WHERE ci.cart_id = v_cart.id
    ORDER BY ci.variant_id ASC
    FOR UPDATE OF inv
  LOOP
    v_item_count := v_item_count + 1;

    IF NOT (v_item.variant_active AND v_item.product_active) THEN
      RAISE EXCEPTION 'PRODUCT_UNAVAILABLE: % is no longer available', v_item.product_name;
    END IF;

    IF v_item.available_qty < v_item.quantity THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK:%:%', v_item.sku, v_item.available_qty;
    END IF;

    v_subtotal_paise := v_subtotal_paise + (v_item.price_paise::BIGINT * v_item.quantity);
    v_total_weight_grams := v_total_weight_grams + (COALESCE(v_item.weight_grams, 0) * v_item.quantity);
    IF v_item.gst_rate_bps > 0 THEN
      v_tax_included_paise := v_tax_included_paise +
        round(((v_item.price_paise::BIGINT * v_item.quantity)::NUMERIC * v_item.gst_rate_bps) / (10000 + v_item.gst_rate_bps))::BIGINT;
    END IF;
  END LOOP;

  IF v_item_count = 0 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Shopping cart is empty';
  END IF;

  -- Coupon evaluation (server-side only)
  v_coupon_code_norm := COALESCE(
    NULLIF(upper(trim(p_coupon_code)), ''),
    NULLIF(upper(trim(v_cart.coupon_code)), '')
  );

  IF v_coupon_code_norm IS NOT NULL THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE code = v_coupon_code_norm
    FOR UPDATE;

    IF v_coupon.id IS NULL OR NOT v_coupon.is_active THEN
      RAISE EXCEPTION 'COUPON_INVALID: Coupon code is invalid or inactive';
    END IF;

    IF now() < v_coupon.starts_at OR (v_coupon.ends_at IS NOT NULL AND now() > v_coupon.ends_at) THEN
      RAISE EXCEPTION 'COUPON_EXPIRED: Coupon is outside its validity window';
    END IF;

    IF v_subtotal_paise < v_coupon.min_order_paise THEN
      RAISE EXCEPTION 'COUPON_MIN_ORDER: Minimum order value not met for coupon';
    END IF;

    IF v_coupon.usage_limit IS NOT NULL AND v_coupon.usage_count >= v_coupon.usage_limit THEN
      RAISE EXCEPTION 'COUPON_EXHAUSTED: Coupon usage limit reached';
    END IF;

    SELECT count(*) INTO v_user_coupon_uses
    FROM public.orders
    WHERE user_id = v_user_id
      AND coupon_id = v_coupon.id
      AND status NOT IN ('cancelled', 'expired');

    IF v_user_coupon_uses >= v_coupon.per_user_limit THEN
      RAISE EXCEPTION 'COUPON_USER_LIMIT: You have already used this coupon';
    END IF;

    IF v_coupon.discount_type = 'flat_paise' THEN
      v_discount_paise := LEAST(v_subtotal_paise, v_coupon.discount_value::BIGINT);
    ELSE
      v_discount_paise := floor((v_subtotal_paise::NUMERIC * v_coupon.discount_value) / 10000)::BIGINT;
      IF v_coupon.max_discount_paise IS NOT NULL THEN
        v_discount_paise := LEAST(v_discount_paise, v_coupon.max_discount_paise::BIGINT);
      END IF;
      v_discount_paise := LEAST(v_discount_paise, v_subtotal_paise);
    END IF;
  END IF;

  -- Shipping & COD fee
  IF v_subtotal_paise >= v_settings.free_shipping_threshold_paise THEN
    v_shipping_paise := 0;
  ELSE
    v_shipping_paise := v_settings.flat_shipping_paise::BIGINT;
  END IF;

  IF p_payment_method = 'cod' THEN
    v_cod_fee_paise := v_settings.cod_fee_paise::BIGINT;
  ELSE
    v_cod_fee_paise := 0;
  END IF;

  v_total_paise := v_subtotal_paise - v_discount_paise + v_shipping_paise + v_cod_fee_paise;

  IF p_payment_method = 'cod' AND v_total_paise > v_settings.cod_max_order_paise THEN
    RAISE EXCEPTION 'COD_LIMIT_EXCEEDED: Order exceeds maximum Cash on Delivery limit';
  END IF;

  IF p_payment_method = 'cod' THEN
    v_order_status := 'confirmed';
    v_payment_status := 'cod_pending';
    v_res_expires_at := NULL;
    v_confirmed_at := now();
  ELSE
    v_order_status := 'pending_payment';
    v_payment_status := 'pending';
    v_res_expires_at := now() + make_interval(mins => v_settings.reservation_ttl_minutes);
    v_confirmed_at := NULL;
  END IF;

  -- Insert order with immutable shipping address snapshot
  INSERT INTO public.orders (
    user_id, status, payment_method, payment_status,
    subtotal_paise, discount_paise, shipping_paise, cod_fee_paise, tax_included_paise, total_paise,
    coupon_id, coupon_code,
    shipping_address_snapshot, total_weight_grams, customer_notes,
    idempotency_key, reservation_expires_at, confirmed_at
  )
  VALUES (
    v_user_id, v_order_status, p_payment_method, v_payment_status,
    v_subtotal_paise, v_discount_paise, v_shipping_paise, v_cod_fee_paise, v_tax_included_paise, v_total_paise,
    v_coupon.id, v_coupon.code,
    jsonb_build_object(
      'label', v_address.label,
      'recipient_name', v_address.recipient_name,
      'phone', v_address.phone,
      'line1', v_address.line1,
      'line2', v_address.line2,
      'landmark', v_address.landmark,
      'city', v_address.city,
      'state', v_address.state,
      'postal_code', v_address.postal_code,
      'country', v_address.country
    ),
    v_total_weight_grams,
    NULLIF(trim(p_customer_notes), ''),
    NULLIF(trim(p_idempotency_key), ''),
    v_res_expires_at,
    v_confirmed_at
  )
  RETURNING id, order_number INTO v_order_id, v_order_number;

  -- Snapshot order items and mutate inventory (deduct for COD, reserve for Razorpay)
  FOR v_item IN
    SELECT
      ci.variant_id,
      ci.quantity,
      pv.product_id,
      pv.sku,
      pv.title AS variant_title,
      pv.mrp_paise,
      pv.price_paise,
      pv.weight_grams,
      p.name AS product_name,
      p.hsn_code,
      p.gst_rate_bps,
      inv.id AS inventory_id,
      inv.stock_qty,
      inv.reserved_qty,
      (
        SELECT pi.url FROM public.product_images pi
        WHERE pi.product_id = p.id
        ORDER BY pi.is_primary DESC, pi.sort_order ASC
        LIMIT 1
      ) AS image_url
    FROM public.cart_items ci
    JOIN public.product_variants pv ON pv.id = ci.variant_id
    JOIN public.products p ON p.id = pv.product_id
    JOIN public.inventory inv ON inv.variant_id = ci.variant_id
    WHERE ci.cart_id = v_cart.id
    ORDER BY ci.variant_id ASC
  LOOP
    INSERT INTO public.order_items (
      order_id, product_id, variant_id, product_name, variant_title, sku,
      hsn_code, gst_rate_bps, weight_grams, image_url,
      quantity, unit_mrp_paise, unit_price_paise, line_total_paise, tax_included_paise
    )
    VALUES (
      v_order_id, v_item.product_id, v_item.variant_id, v_item.product_name, v_item.variant_title, v_item.sku,
      v_item.hsn_code, v_item.gst_rate_bps, v_item.weight_grams, v_item.image_url,
      v_item.quantity, v_item.mrp_paise, v_item.price_paise,
      (v_item.price_paise::BIGINT * v_item.quantity),
      CASE WHEN v_item.gst_rate_bps > 0
        THEN round(((v_item.price_paise::BIGINT * v_item.quantity)::NUMERIC * v_item.gst_rate_bps) / (10000 + v_item.gst_rate_bps))::BIGINT
        ELSE 0
      END
    );

    IF p_payment_method = 'cod' THEN
      UPDATE public.inventory
      SET stock_qty = stock_qty - v_item.quantity
      WHERE id = v_item.inventory_id;

      INSERT INTO public.inventory_movements (
        variant_id, order_id, movement_type, qty_delta, stock_after, reserved_after, reason, created_by
      )
      VALUES (
        v_item.variant_id, v_order_id, 'deduct', -v_item.quantity,
        v_item.stock_qty - v_item.quantity, v_item.reserved_qty,
        'COD order confirmed', v_user_id
      );
    ELSE
      UPDATE public.inventory
      SET reserved_qty = reserved_qty + v_item.quantity
      WHERE id = v_item.inventory_id;

      INSERT INTO public.inventory_movements (
        variant_id, order_id, movement_type, qty_delta, stock_after, reserved_after, reason, created_by
      )
      VALUES (
        v_item.variant_id, v_order_id, 'reserve', v_item.quantity,
        v_item.stock_qty, v_item.reserved_qty + v_item.quantity,
        'Razorpay checkout reservation', v_user_id
      );
    END IF;
  END LOOP;

  -- Create initial payment attempt row
  INSERT INTO public.payments (
    order_id, attempt_number, provider, status, amount_paise, currency
  )
  VALUES (
    v_order_id, 1, p_payment_method,
    CASE WHEN p_payment_method = 'cod' THEN 'cod_pending' ELSE 'created' END,
    v_total_paise, 'INR'
  );

  -- Record initial order status history
  INSERT INTO public.order_status_history (order_id, from_status, to_status, note, changed_by)
  VALUES (
    v_order_id, NULL, v_order_status,
    CASE WHEN p_payment_method = 'cod' THEN 'COD order placed' ELSE 'Awaiting Razorpay payment' END,
    v_user_id
  );

  -- For COD: increment coupon usage and clear cart immediately
  IF p_payment_method = 'cod' THEN
    IF v_coupon.id IS NOT NULL THEN
      UPDATE public.coupons SET usage_count = usage_count + 1 WHERE id = v_coupon.id;
    END IF;
    DELETE FROM public.cart_items WHERE cart_id = v_cart.id;
    UPDATE public.carts SET coupon_code = NULL WHERE id = v_cart.id;
  END IF;

  RETURN jsonb_build_object(
    'idempotent_replay', false,
    'order_id', v_order_id,
    'order_number', v_order_number,
    'status', v_order_status,
    'payment_method', p_payment_method,
    'payment_status', v_payment_status,
    'total_paise', v_total_paise,
    'reservation_expires_at', v_res_expires_at
  );
END;
$$;

-- 5. Create New Payment Retry Attempt (for failed/dismissed Razorpay modal while hold is valid)
CREATE OR REPLACE FUNCTION public.create_payment_retry_attempt(
  p_order_id          UUID,
  p_razorpay_order_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id      UUID := auth.uid();
  v_order        RECORD;
  v_next_attempt INTEGER;
  v_payment_id   UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Authentication required';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND user_id = v_user_id
  FOR UPDATE;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND: Order not found';
  END IF;

  IF v_order.status <> 'pending_payment' OR v_order.payment_method <> 'razorpay' THEN
    RAISE EXCEPTION 'CONFLICT: Order is not awaiting online payment';
  END IF;

  IF v_order.reservation_expires_at IS NOT NULL AND v_order.reservation_expires_at <= now() THEN
    RAISE EXCEPTION 'EXPIRED: Order reservation window has expired';
  END IF;

  SELECT COALESCE(MAX(attempt_number), 0) + 1 INTO v_next_attempt
  FROM public.payments
  WHERE order_id = p_order_id;

  INSERT INTO public.payments (
    order_id, attempt_number, provider, status, amount_paise, currency, razorpay_order_id
  )
  VALUES (
    p_order_id, v_next_attempt, 'razorpay', 'created', v_order.total_paise, 'INR', p_razorpay_order_id
  )
  RETURNING id INTO v_payment_id;

  RETURN jsonb_build_object(
    'payment_id', v_payment_id,
    'attempt_number', v_next_attempt,
    'razorpay_order_id', p_razorpay_order_id
  );
END;
$$;

-- 6. Confirm Razorpay Payment Idempotently (Client Verify + Webhook)
CREATE OR REPLACE FUNCTION public.confirm_razorpay_payment(
  p_order_id            UUID,
  p_razorpay_order_id   TEXT,
  p_razorpay_payment_id TEXT,
  p_razorpay_signature  TEXT DEFAULT NULL,
  p_method_detail       TEXT DEFAULT NULL,
  p_raw_metadata        JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order         RECORD;
  v_item          RECORD;
  v_inv           RECORD;
  v_was_expired   BOOLEAN := false;
  v_stock_ok      BOOLEAN := true;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND: Order not found';
  END IF;

  -- Idempotent exit if already paid
  IF v_order.payment_status = 'paid' THEN
    RETURN jsonb_build_object('already_paid', true, 'order_id', v_order.id, 'status', v_order.status);
  END IF;

  v_was_expired := (v_order.status = 'expired');

  -- Update payment row
  UPDATE public.payments
  SET status = 'captured',
      razorpay_payment_id = p_razorpay_payment_id,
      razorpay_signature = COALESCE(p_razorpay_signature, razorpay_signature),
      method_detail = COALESCE(p_method_detail, method_detail),
      raw_metadata = COALESCE(raw_metadata, '{}'::jsonb) || COALESCE(p_raw_metadata, '{}'::jsonb),
      paid_at = now()
  WHERE order_id = p_order_id
    AND razorpay_order_id = p_razorpay_order_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: Matching Razorpay payment attempt not found';
  END IF;

  IF v_was_expired THEN
    -- Late capture after reservation expiry: verify whether physical available_qty still covers order
    FOR v_item IN
      SELECT oi.variant_id, oi.quantity, inv.id AS inventory_id, inv.available_qty
      FROM public.order_items oi
      JOIN public.inventory inv ON inv.variant_id = oi.variant_id
      WHERE oi.order_id = p_order_id
      ORDER BY oi.variant_id ASC
      FOR UPDATE OF inv
    LOOP
      IF v_item.available_qty < v_item.quantity THEN
        v_stock_ok := false;
      END IF;
    END LOOP;

    IF NOT v_stock_ok THEN
      UPDATE public.orders
      SET payment_status = 'paid'
      WHERE id = p_order_id;

      INSERT INTO public.order_status_history (order_id, from_status, to_status, note)
      VALUES (p_order_id, v_order.status, v_order.status, 'Payment captured after expiry but stock exhausted; refund required');

      RETURN jsonb_build_object(
        'already_paid', false,
        'needs_refund', true,
        'order_id', p_order_id,
        'status', v_order.status
      );
    END IF;

    -- Stock still available: deduct directly
    FOR v_item IN
      SELECT oi.variant_id, oi.quantity, inv.id AS inventory_id, inv.stock_qty, inv.reserved_qty
      FROM public.order_items oi
      JOIN public.inventory inv ON inv.variant_id = oi.variant_id
      WHERE oi.order_id = p_order_id
      ORDER BY oi.variant_id ASC
    LOOP
      UPDATE public.inventory
      SET stock_qty = stock_qty - v_item.quantity
      WHERE id = v_item.inventory_id;

      INSERT INTO public.inventory_movements (
        variant_id, order_id, movement_type, qty_delta, stock_after, reserved_after, reason
      )
      VALUES (
        v_item.variant_id, p_order_id, 'deduct', -v_item.quantity,
        v_item.stock_qty - v_item.quantity, v_item.reserved_qty,
        'Late Razorpay capture fulfilled from available stock'
      );
    END LOOP;
  ELSE
    -- Normal path: convert reserved_qty into stock deduction
    FOR v_item IN
      SELECT oi.variant_id, oi.quantity, inv.id AS inventory_id, inv.stock_qty, inv.reserved_qty
      FROM public.order_items oi
      JOIN public.inventory inv ON inv.variant_id = oi.variant_id
      WHERE oi.order_id = p_order_id
      ORDER BY oi.variant_id ASC
      FOR UPDATE OF inv
    LOOP
      UPDATE public.inventory
      SET stock_qty = stock_qty - v_item.quantity,
          reserved_qty = GREATEST(0, reserved_qty - v_item.quantity)
      WHERE id = v_item.inventory_id;

      INSERT INTO public.inventory_movements (
        variant_id, order_id, movement_type, qty_delta, stock_after, reserved_after, reason
      )
      VALUES (
        v_item.variant_id, p_order_id, 'deduct', -v_item.quantity,
        v_item.stock_qty - v_item.quantity, GREATEST(0, v_item.reserved_qty - v_item.quantity),
        'Razorpay payment captured'
      );
    END LOOP;
  END IF;

  UPDATE public.orders
  SET status = 'confirmed',
      payment_status = 'paid',
      confirmed_at = COALESCE(confirmed_at, now())
  WHERE id = p_order_id;

  IF v_order.coupon_id IS NOT NULL THEN
    UPDATE public.coupons
    SET usage_count = usage_count + 1
    WHERE id = v_order.coupon_id;
  END IF;

  -- Clear user's cart
  DELETE FROM public.cart_items
  WHERE cart_id IN (SELECT id FROM public.carts WHERE user_id = v_order.user_id);

  UPDATE public.carts
  SET coupon_code = NULL
  WHERE user_id = v_order.user_id;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, note)
  VALUES (p_order_id, v_order.status, 'confirmed', 'Razorpay payment captured');

  RETURN jsonb_build_object(
    'already_paid', false,
    'needs_refund', false,
    'order_id', p_order_id,
    'status', 'confirmed'
  );
END;
$$;

-- 7. Mark Razorpay Payment Attempt Failed (Preserves order hold until TTL for retries)
CREATE OR REPLACE FUNCTION public.mark_razorpay_payment_failed(
  p_razorpay_order_id   TEXT,
  p_razorpay_payment_id TEXT DEFAULT NULL,
  p_failure_code        TEXT DEFAULT NULL,
  p_failure_reason      TEXT DEFAULT NULL,
  p_raw_metadata        JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.payments
  SET status = 'failed',
      razorpay_payment_id = COALESCE(p_razorpay_payment_id, razorpay_payment_id),
      failure_code = p_failure_code,
      failure_reason = p_failure_reason,
      raw_metadata = COALESCE(raw_metadata, '{}'::jsonb) || COALESCE(p_raw_metadata, '{}'::jsonb)
  WHERE razorpay_order_id = p_razorpay_order_id
    AND status IN ('created', 'authorized');
END;
$$;

-- 8. Release Expired Stock Reservations (Called by Vercel Cron)
CREATE OR REPLACE FUNCTION public.release_expired_reservations()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order          RECORD;
  v_item           RECORD;
  v_released_count INTEGER := 0;
BEGIN
  FOR v_order IN
    SELECT id
    FROM public.orders
    WHERE status = 'pending_payment'
      AND reservation_expires_at IS NOT NULL
      AND reservation_expires_at < now()
    FOR UPDATE SKIP LOCKED
  LOOP
    FOR v_item IN
      SELECT oi.variant_id, oi.quantity, inv.id AS inventory_id, inv.stock_qty, inv.reserved_qty
      FROM public.order_items oi
      JOIN public.inventory inv ON inv.variant_id = oi.variant_id
      WHERE oi.order_id = v_order.id
      ORDER BY oi.variant_id ASC
      FOR UPDATE OF inv
    LOOP
      UPDATE public.inventory
      SET reserved_qty = GREATEST(0, reserved_qty - v_item.quantity)
      WHERE id = v_item.inventory_id;

      INSERT INTO public.inventory_movements (
        variant_id, order_id, movement_type, qty_delta, stock_after, reserved_after, reason
      )
      VALUES (
        v_item.variant_id, v_order.id, 'release', -v_item.quantity,
        v_item.stock_qty, GREATEST(0, v_item.reserved_qty - v_item.quantity),
        'Reservation expired after TTL'
      );
    END LOOP;

    UPDATE public.orders
    SET status = 'expired',
        payment_status = CASE WHEN payment_status = 'pending' THEN 'failed' ELSE payment_status END
    WHERE id = v_order.id;

    INSERT INTO public.order_status_history (order_id, from_status, to_status, note)
    VALUES (v_order.id, 'pending_payment', 'expired', 'Payment reservation window expired');

    v_released_count := v_released_count + 1;
  END LOOP;

  RETURN v_released_count;
END;
$$;

-- 9. Cancel Order Atomically (Customer or Admin)
CREATE OR REPLACE FUNCTION public.cancel_order(
  p_order_id UUID,
  p_reason   TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_is_admin BOOLEAN := public.is_admin();
  v_order    RECORD;
  v_item     RECORD;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Authentication required';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND: Order not found';
  END IF;

  IF NOT v_is_admin AND v_order.user_id <> v_actor_id THEN
    RAISE EXCEPTION 'FORBIDDEN: You cannot cancel this order';
  END IF;

  IF v_is_admin THEN
    IF v_order.status NOT IN ('pending_payment', 'confirmed', 'packed') THEN
      RAISE EXCEPTION 'CONFLICT: Order in status % cannot be cancelled', v_order.status;
    END IF;
  ELSE
    IF v_order.status NOT IN ('pending_payment', 'confirmed') THEN
      RAISE EXCEPTION 'CONFLICT: Order in status % cannot be cancelled by customer', v_order.status;
    END IF;
  END IF;

  FOR v_item IN
    SELECT oi.variant_id, oi.quantity, inv.id AS inventory_id, inv.stock_qty, inv.reserved_qty
    FROM public.order_items oi
    JOIN public.inventory inv ON inv.variant_id = oi.variant_id
    WHERE oi.order_id = p_order_id
    ORDER BY oi.variant_id ASC
    FOR UPDATE OF inv
  LOOP
    IF v_order.status = 'pending_payment' THEN
      UPDATE public.inventory
      SET reserved_qty = GREATEST(0, reserved_qty - v_item.quantity)
      WHERE id = v_item.inventory_id;

      INSERT INTO public.inventory_movements (
        variant_id, order_id, movement_type, qty_delta, stock_after, reserved_after, reason, created_by
      )
      VALUES (
        v_item.variant_id, p_order_id, 'release', -v_item.quantity,
        v_item.stock_qty, GREATEST(0, v_item.reserved_qty - v_item.quantity),
        COALESCE(NULLIF(trim(p_reason), ''), 'Order cancelled'), v_actor_id
      );
    ELSE
      UPDATE public.inventory
      SET stock_qty = stock_qty + v_item.quantity
      WHERE id = v_item.inventory_id;

      INSERT INTO public.inventory_movements (
        variant_id, order_id, movement_type, qty_delta, stock_after, reserved_after, reason, created_by
      )
      VALUES (
        v_item.variant_id, p_order_id, 'return', v_item.quantity,
        v_item.stock_qty + v_item.quantity, v_item.reserved_qty,
        COALESCE(NULLIF(trim(p_reason), ''), 'Order cancelled'), v_actor_id
      );
    END IF;
  END LOOP;

  UPDATE public.orders
  SET status = 'cancelled',
      cancelled_at = now()
  WHERE id = p_order_id;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, note, changed_by)
  VALUES (
    p_order_id, v_order.status, 'cancelled',
    COALESCE(NULLIF(trim(p_reason), ''), 'Cancelled'), v_actor_id
  );

  IF v_is_admin THEN
    INSERT INTO public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id, old_values, new_values
    )
    VALUES (
      v_actor_id, 'admin', 'order.cancel', 'orders', p_order_id,
      jsonb_build_object('status', v_order.status),
      jsonb_build_object('status', 'cancelled', 'reason', p_reason)
    );
  END IF;

  RETURN jsonb_build_object('order_id', p_order_id, 'status', 'cancelled');
END;
$$;

-- 10. Admin Order Fulfillment Transition + Shipment Tracking Update
CREATE OR REPLACE FUNCTION public.admin_update_order_status(
  p_order_id        UUID,
  p_to_status       TEXT,
  p_carrier_name    TEXT DEFAULT NULL,
  p_tracking_number TEXT DEFAULT NULL,
  p_tracking_url    TEXT DEFAULT NULL,
  p_note            TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_order    RECORD;
  v_allowed  BOOLEAN := false;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN: Admin privileges required';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND: Order not found';
  END IF;

  v_allowed := (
    (v_order.status = 'confirmed' AND p_to_status = 'packed') OR
    (v_order.status = 'packed' AND p_to_status = 'shipped') OR
    (v_order.status = 'shipped' AND p_to_status = 'delivered')
  );

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'CONFLICT: Invalid order transition from % to %', v_order.status, p_to_status;
  END IF;

  UPDATE public.orders
  SET status = p_to_status,
      tracking_carrier = COALESCE(NULLIF(trim(p_carrier_name), ''), tracking_carrier),
      tracking_number = COALESCE(NULLIF(trim(p_tracking_number), ''), tracking_number),
      shipped_at = CASE WHEN p_to_status = 'shipped' THEN COALESCE(shipped_at, now()) ELSE shipped_at END,
      delivered_at = CASE WHEN p_to_status = 'delivered' THEN COALESCE(delivered_at, now()) ELSE delivered_at END
  WHERE id = p_order_id;

  IF p_to_status IN ('packed', 'shipped', 'delivered') THEN
    IF EXISTS (SELECT 1 FROM public.shipments WHERE order_id = p_order_id) THEN
      UPDATE public.shipments
      SET carrier_name = COALESCE(NULLIF(trim(p_carrier_name), ''), carrier_name),
          tracking_number = COALESCE(NULLIF(trim(p_tracking_number), ''), tracking_number),
          tracking_url = COALESCE(NULLIF(trim(p_tracking_url), ''), tracking_url),
          status = CASE
            WHEN p_to_status = 'packed' THEN 'label_created'
            WHEN p_to_status = 'shipped' THEN 'in_transit'
            WHEN p_to_status = 'delivered' THEN 'delivered'
            ELSE status
          END,
          dispatched_at = CASE WHEN p_to_status = 'shipped' THEN COALESCE(dispatched_at, now()) ELSE dispatched_at END,
          delivered_at = CASE WHEN p_to_status = 'delivered' THEN COALESCE(delivered_at, now()) ELSE delivered_at END
      WHERE order_id = p_order_id;
    ELSE
      INSERT INTO public.shipments (
        order_id, provider, carrier_name, tracking_number, tracking_url,
        status, weight_grams, dispatched_at, delivered_at, created_by
      )
      VALUES (
        p_order_id, 'manual', NULLIF(trim(p_carrier_name), ''), NULLIF(trim(p_tracking_number), ''), NULLIF(trim(p_tracking_url), ''),
        CASE
          WHEN p_to_status = 'packed' THEN 'label_created'
          WHEN p_to_status = 'shipped' THEN 'in_transit'
          WHEN p_to_status = 'delivered' THEN 'delivered'
          ELSE 'pending'
        END,
        NULLIF(v_order.total_weight_grams, 0),
        CASE WHEN p_to_status = 'shipped' THEN now() ELSE NULL END,
        CASE WHEN p_to_status = 'delivered' THEN now() ELSE NULL END,
        v_actor_id
      );
    END IF;
  END IF;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, note, changed_by)
  VALUES (p_order_id, v_order.status, p_to_status, NULLIF(trim(p_note), ''), v_actor_id);

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, old_values, new_values
  )
  VALUES (
    v_actor_id, 'admin', 'order.status_change', 'orders', p_order_id,
    jsonb_build_object('status', v_order.status),
    jsonb_build_object('status', p_to_status, 'carrier', p_carrier_name, 'tracking_number', p_tracking_number)
  );

  RETURN jsonb_build_object('order_id', p_order_id, 'status', p_to_status);
END;
$$;
