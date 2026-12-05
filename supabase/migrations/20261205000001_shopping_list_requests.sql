-- ============================================================================
-- Migration 007: Customer Scanned / Uploaded Shopping Lists & Admin Processing
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.list_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number text NOT NULL UNIQUE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text,
  delivery_address jsonb NOT NULL,
  customer_notes text,
  image_storage_path text,
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN (
      'submitted',
      'reviewing',
      'quoted',
      'confirmed',
      'packed',
      'dispatched',
      'delivered',
      'cancelled'
    )),
  admin_notes text,
  quoted_total_paise integer NOT NULL DEFAULT 0 CHECK (quoted_total_paise >= 0),
  payment_method text NOT NULL DEFAULT 'cod'
    CHECK (payment_method IN ('cod', 'upi', 'online', 'pending')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.list_request_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_request_id uuid NOT NULL REFERENCES public.list_requests(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  item_name text NOT NULL,
  quantity_text text NOT NULL DEFAULT '1',
  unit_price_paise integer NOT NULL DEFAULT 0 CHECK (unit_price_paise >= 0),
  line_total_paise integer NOT NULL DEFAULT 0 CHECK (line_total_paise >= 0),
  is_available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_list_requests_user_created
  ON public.list_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_list_requests_status_created
  ON public.list_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_list_request_items_list_id
  ON public.list_request_items (list_request_id, sort_order, created_at);

-- Updated-at trigger
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_list_requests_updated_at'
  ) THEN
    CREATE TRIGGER trg_list_requests_updated_at
      BEFORE UPDATE ON public.list_requests
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- Row Level Security
ALTER TABLE public.list_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.list_request_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers read own list requests and admins read all" ON public.list_requests;
CREATE POLICY "Customers read own list requests and admins read all"
  ON public.list_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage all list requests" ON public.list_requests;
CREATE POLICY "Admins manage all list requests"
  ON public.list_requests FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Customers read own list request items and admins read all" ON public.list_request_items;
CREATE POLICY "Customers read own list request items and admins read all"
  ON public.list_request_items FOR SELECT TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.list_requests lr
      WHERE lr.id = list_request_items.list_request_id AND lr.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admins manage all list request items" ON public.list_request_items;
CREATE POLICY "Admins manage all list request items"
  ON public.list_request_items FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Private Storage Bucket for Customer List Scans (signed URLs only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('shopping-lists', 'shopping-lists', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Admins read all shopping list images" ON storage.objects;
CREATE POLICY "Admins read all shopping list images"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'shopping-lists' AND public.is_admin());

DROP POLICY IF EXISTS "Admins manage shopping list images" ON storage.objects;
CREATE POLICY "Admins manage shopping list images"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'shopping-lists' AND public.is_admin())
  WITH CHECK (bucket_id = 'shopping-lists' AND public.is_admin());
