-- ==============================================================================
-- ABRISH MART (abrishmart.store) - 6,000+ PRODUCTS PERFORMANCE & SYNC OPTIMIZATION
-- ==============================================================================
-- Run this once in Supabase Dashboard -> SQL Editor:
-- https://supabase.com/dashboard/project/mioulpysliiedyekztyo/sql/new
-- ==============================================================================

-- 1. Enable pg_trgm for instant ILIKE '%search%' queries on 6,000+ products
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 2. Composite & Search Indexes on public.products
CREATE INDEX IF NOT EXISTS idx_products_active_created
  ON public.products (is_active, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_active_cat_created
  ON public.products (is_active, category_slug, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_active_subcat_created
  ON public.products (is_active, subcategory_slug, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_active_flash_created
  ON public.products (is_active, is_flash_deal, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_active_price
  ON public.products (is_active, price ASC);

CREATE INDEX IF NOT EXISTS idx_products_hhc_product_id
  ON public.products (hhc_product_id)
  WHERE hhc_product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_sku
  ON public.products (sku)
  WHERE sku IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_title_trgm
  ON public.products USING gin (title gin_trgm_ops);

-- 3. Fast Category Product Counts RPC (returns < 1KB even with 50,000 products)
CREATE OR REPLACE FUNCTION public.get_category_counts()
RETURNS TABLE (
  category_slug TEXT,
  total_count BIGINT,
  active_count BIGINT,
  featured_count BIGINT,
  flash_count BIGINT,
  low_stock_count BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  SELECT
    p.category_slug,
    COUNT(*)::BIGINT AS total_count,
    COUNT(*) FILTER (WHERE p.is_active = TRUE)::BIGINT AS active_count,
    COUNT(*) FILTER (WHERE p.is_featured = TRUE)::BIGINT AS featured_count,
    COUNT(*) FILTER (WHERE p.is_flash_deal = TRUE)::BIGINT AS flash_count,
    COUNT(*) FILTER (WHERE p.stock < 10)::BIGINT AS low_stock_count
  FROM public.products p
  GROUP BY p.category_slug;
$$;

GRANT EXECUTE ON FUNCTION public.get_category_counts() TO anon, authenticated, service_role;

-- 4. Ultra-Fast Homepage Shelves RPC (fetches up to N lightweight products per category in 1 query)
CREATE OR REPLACE FUNCTION public.get_homepage_shelves(per_category_limit INT DEFAULT 12)
RETURNS TABLE (
  id TEXT,
  title TEXT,
  slug TEXT,
  price NUMERIC,
  original_price NUMERIC,
  wholesale_price NUMERIC,
  stock INT,
  thumbnail_url TEXT,
  category_slug TEXT,
  subcategory_slug TEXT,
  child_subcategory_slug TEXT,
  is_active BOOLEAN,
  is_featured BOOLEAN,
  is_flash_deal BOOLEAN,
  rating NUMERIC,
  reviews_count INT,
  sku TEXT,
  hhc_product_id BIGINT,
  hhc_store_id INT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH ranked AS (
    SELECT
      p.id, p.title, p.slug, p.price, p.original_price, p.wholesale_price,
      p.stock, p.thumbnail_url, p.category_slug, p.subcategory_slug,
      p.child_subcategory_slug, p.is_active, p.is_featured, p.is_flash_deal,
      p.rating, p.reviews_count, p.sku, p.hhc_product_id, p.hhc_store_id, p.created_at,
      ROW_NUMBER() OVER (PARTITION BY p.category_slug ORDER BY p.created_at DESC) AS rn
    FROM public.products p
    WHERE p.is_active = TRUE
  )
  SELECT
    id, title, slug, price, original_price, wholesale_price,
    stock, thumbnail_url, category_slug, subcategory_slug,
    child_subcategory_slug, is_active, is_featured, is_flash_deal,
    rating, reviews_count, sku, hhc_product_id, hhc_store_id, created_at
  FROM ranked
  WHERE rn <= GREATEST(1, LEAST(per_category_limit, 24))
  ORDER BY category_slug, created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_homepage_shelves(INT) TO anon, authenticated, service_role;

-- 5. Create Storage Buckets for Product & Banner Uploads (prevents broken local blob: fallback)
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('abrishmart-media', 'abrishmart-media', true),
  ('product-galleries', 'product-galleries', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read abrishmart media" ON storage.objects;
DROP POLICY IF EXISTS "Public upload abrishmart media" ON storage.objects;
DROP POLICY IF EXISTS "Public update abrishmart media" ON storage.objects;

CREATE POLICY "Public read abrishmart media"
  ON storage.objects FOR SELECT
  USING (bucket_id IN ('abrishmart-media', 'product-galleries'));

CREATE POLICY "Public upload abrishmart media"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id IN ('abrishmart-media', 'product-galleries'));

CREATE POLICY "Public update abrishmart media"
  ON storage.objects FOR UPDATE
  USING (bucket_id IN ('abrishmart-media', 'product-galleries'));

-- 6. Refresh planner statistics
ANALYZE public.products;
ANALYZE public.categories;
ANALYZE public.orders;
