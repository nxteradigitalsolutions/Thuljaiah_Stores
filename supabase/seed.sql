-- ============================================================================
-- Development / Test Seed Data ONLY (Never run with real PII or in production)
-- ============================================================================

-- 1. Store Settings (Ensure default dev policy exists)
INSERT INTO public.store_settings (
  singleton_key, store_name, flat_shipping_paise, free_shipping_threshold_paise,
  cod_enabled, cod_fee_paise, cod_max_order_paise, reservation_ttl_minutes
)
VALUES ('default', 'Thuljaiah Stores', 4900, 49900, true, 0, 500000, 15)
ON CONFLICT (singleton_key) DO NOTHING;

-- 2. Top-Level Categories & Subcategories (Deterministic dev UUIDs)
INSERT INTO public.categories (id, parent_id, name, slug, description, sort_order, is_active)
VALUES
  ('11111111-1111-4111-8111-111111111101', NULL, 'Puja Items', 'puja-items', 'Authentic samagri, camphor, incense, wicks, and traditional brassware for daily worship and festivals.', 1, true),
  ('11111111-1111-4111-8111-111111111102', NULL, 'Kirana Items', 'kirana-items', 'Pure unpolished dals, cold-pressed cooking oils, aromatic spices, and daily household staples.', 2, true),
  ('11111111-1111-4111-8111-111111111103', NULL, 'Ayurvedic General Items', 'ayurvedic-general-items', 'Traditional herbal churnas, tailams, and daily wellness formulations.', 3, true),
  ('11111111-1111-4111-8111-111111111201', '11111111-1111-4111-8111-111111111101', 'Camphor & Incense', 'camphor-and-incense', 'Pure Bhimseni camphor, hand-rolled agarbatti, and dhoop cones.', 1, true),
  ('11111111-1111-4111-8111-111111111202', '11111111-1111-4111-8111-111111111102', 'Pulses & Staples', 'pulses-and-staples', 'Unpolished dals, millets, and cold-pressed oils.', 1, true),
  ('11111111-1111-4111-8111-111111111203', '11111111-1111-4111-8111-111111111103', 'Herbal Churnas', 'herbal-churnas', 'Single-herb powders and classical Ayurvedic blends.', 1, true)
ON CONFLICT (id) DO NOTHING;

-- 3. Sample Development Products
INSERT INTO public.products (
  id, category_id, name, slug, short_description, description, brand, hsn_code, gst_rate_bps, is_featured, is_active, attributes
)
VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111201',
    'Pure Bhimseni Camphor',
    'pure-bhimseni-camphor',
    '100% pure crystalline Bhimseni kapoor with zero residue.',
    'Traditional pine-derived Bhimseni camphor crystals ideal for daily aarti, homam, and aromatic purification.',
    'Thuljaiah Essentials',
    '2914',
    1800,
    true,
    true,
    '{"origin": "India", "burn_residue": "Zero ash"}'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111202',
    'Unpolished Toor Dal',
    'unpolished-toor-dal',
    'Farm-sourced unpolished red gram dal rich in natural protein.',
    'Cleaned, unpolished Toor Dal without artificial oil or marble powder coating.',
    'Thuljaiah Harvest',
    '0713',
    0,
    true,
    true,
    '{"shelf_life": "9 months", "processing": "Unpolished"}'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    '11111111-1111-4111-8111-111111111203',
    'Organic Ashwagandha Churna',
    'organic-ashwagandha-churna',
    'Finely milled Withania somnifera root powder for daily vitality.',
    'Shade-dried Nagori Ashwagandha root churna packed in food-grade airtight pouches.',
    'Thuljaiah Ayurveda',
    '3004',
    1200,
    true,
    true,
    '{"shelf_life": "24 months", "dosage": "1/2 tsp with warm milk or water"}'::jsonb
  )
ON CONFLICT (id) DO NOTHING;

-- 4. Sample Variants (Prices in integer paise; inventory rows auto-created by trigger)
INSERT INTO public.product_variants (
  id, product_id, sku, title, mrp_paise, price_paise, weight_grams, is_default, is_active, sort_order
)
VALUES
  ('33333333-3333-4333-8333-333333333301', '22222222-2222-4222-8222-222222222201', 'PUJA-CAM-100G', '100g Jar', 19900, 16500, 130, true, true, 1),
  ('33333333-3333-4333-8333-333333333302', '22222222-2222-4222-8222-222222222201', 'PUJA-CAM-250G', '250g Jar', 44900, 37500, 290, false, true, 2),
  ('33333333-3333-4333-8333-333333333303', '22222222-2222-4222-8222-222222222202', 'KIR-TOOR-1KG',  '1 kg Pack', 19500, 17200, 1020, true, true, 1),
  ('33333333-3333-4333-8333-333333333304', '22222222-2222-4222-8222-222222222203', 'AYU-ASHW-100G', '100g Pouch', 22000, 18900, 120, true, true, 1)
ON CONFLICT (id) DO NOTHING;

-- 5. Initial Development Stock & Restock Ledger
UPDATE public.inventory
SET stock_qty = 50, low_stock_threshold = 5
WHERE variant_id IN (
  '33333333-3333-4333-8333-333333333301',
  '33333333-3333-4333-8333-333333333302',
  '33333333-3333-4333-8333-333333333303',
  '33333333-3333-4333-8333-333333333304'
);

INSERT INTO public.inventory_movements (variant_id, movement_type, qty_delta, stock_after, reserved_after, reason)
SELECT variant_id, 'restock', 50, 50, 0, 'Initial development seed stock'
FROM public.inventory
WHERE variant_id IN (
  '33333333-3333-4333-8333-333333333301',
  '33333333-3333-4333-8333-333333333302',
  '33333333-3333-4333-8333-333333333303',
  '33333333-3333-4333-8333-333333333304'
)
AND NOT EXISTS (
  SELECT 1 FROM public.inventory_movements im
  WHERE im.variant_id = inventory.variant_id AND im.reason = 'Initial development seed stock'
);

-- 6. Sample Development Coupons
INSERT INTO public.coupons (
  code, description, discount_type, discount_value, max_discount_paise, min_order_paise, usage_limit, per_user_limit, is_active
)
VALUES
  ('WELCOME10', '10% off on first order above Rs. 299 (up to Rs. 100)', 'percentage', 1000, 10000, 29900, 1000, 1, true),
  ('FESTIVE50', 'Flat Rs. 50 off on orders above Rs. 499', 'flat_paise', 5000, NULL, 49900, 500, 2, true)
ON CONFLICT (code) DO NOTHING;

-- NOTE (Local Dev Admin Promotion):
-- After registering a test admin user via Supabase Auth in local dev, promote via SQL console:
-- INSERT INTO public.user_roles (user_id, role) VALUES ('<DEV_USER_UUID>', 'admin') ON CONFLICT DO NOTHING;
