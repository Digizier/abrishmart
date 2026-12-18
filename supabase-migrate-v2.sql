-- ==============================================================================
-- ABRISH MART - V2 SCHEMA UPGRADE (COUPON MAX LIMITS + WHATSAPP ORDER TOGGLE)
-- ==============================================================================
-- Run once in Supabase Dashboard -> SQL Editor:
-- https://supabase.com/dashboard/project/mioulpysliiedyekztyo/sql/new
-- ==============================================================================

-- 1. Coupons: Maximum Order Amount (max_spend) & Maximum Discount Cap (max_discount)
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS max_spend NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_discount NUMERIC DEFAULT 0;

-- 2. Store Settings: WhatsApp Direct Order Button Enable / Disable Toggle
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS whatsapp_order_enabled BOOLEAN DEFAULT TRUE;

UPDATE public.store_settings
SET whatsapp_order_enabled = COALESCE(whatsapp_order_enabled, TRUE)
WHERE id = 1;

-- 3. Helpful sort index for banners
CREATE INDEX IF NOT EXISTS idx_banners_active_sort
  ON public.banners (is_active, sort_order ASC);
