-- ==============================================================================
-- JaldiShop Migration V48: Composite Index for Merchant Analytics
-- Version: V48__add_merchant_analytics_composite_indexes.sql
-- Description:
--   Adds composite index (store_id, confirmed_at DESC) on orders so merchant
--   analytics queries (daily series, distributions, period comparison) perform
--   an Index Scan scoped to the merchant store instead of scanning global orders.
-- ==============================================================================

CREATE INDEX IF NOT EXISTS idx_orders_store_confirmed_at
    ON orders (store_id, confirmed_at DESC);
