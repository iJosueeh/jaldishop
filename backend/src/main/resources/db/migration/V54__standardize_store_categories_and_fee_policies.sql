-- ==============================================================================
-- JaldiShop Migration V54: Standardize store_categories, fee_policies & promo_codes
-- ==============================================================================

-- 1. store_categories: display_order + case-insensitive uniqueness
ALTER TABLE store_categories
    ADD COLUMN IF NOT EXISTS display_order INT NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS uq_store_categories_name_ci
    ON store_categories (LOWER(TRIM(name)));

CREATE UNIQUE INDEX IF NOT EXISTS uq_store_categories_slug_ci
    ON store_categories (LOWER(TRIM(slug)));

CREATE INDEX IF NOT EXISTS idx_store_categories_status_order
    ON store_categories (status, display_order, name);

-- 2. fee_policies: store_id scope, validity range, and rate/amount constraints
ALTER TABLE fee_policies
    ADD COLUMN IF NOT EXISTS store_id UUID NULL REFERENCES stores(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS valid_from TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS valid_to TIMESTAMPTZ NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_fee_policies_take_rate') THEN
        ALTER TABLE fee_policies
            ADD CONSTRAINT chk_fee_policies_take_rate
            CHECK (merchant_take_rate_pct >= 0.0000 AND merchant_take_rate_pct <= 1.0000);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_fee_policies_cash_take_rate') THEN
        ALTER TABLE fee_policies
            ADD CONSTRAINT chk_fee_policies_cash_take_rate
            CHECK (merchant_cash_take_rate_pct >= 0.0000 AND merchant_cash_take_rate_pct <= 1.0000);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_fee_policies_igv_rate') THEN
        ALTER TABLE fee_policies
            ADD CONSTRAINT chk_fee_policies_igv_rate
            CHECK (igv_rate >= 0.0000 AND igv_rate <= 1.0000);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_fee_policies_service_fee_fixed') THEN
        ALTER TABLE fee_policies
            ADD CONSTRAINT chk_fee_policies_service_fee_fixed
            CHECK (customer_service_fee_fixed >= 0.00);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_fee_policies_service_fee_waive') THEN
        ALTER TABLE fee_policies
            ADD CONSTRAINT chk_fee_policies_service_fee_waive
            CHECK (customer_service_fee_threshold_waive >= 0.00);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_fee_policies_validity_range') THEN
        ALTER TABLE fee_policies
            ADD CONSTRAINT chk_fee_policies_validity_range
            CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to > valid_from);
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_fee_policies_name_ci
    ON fee_policies (LOWER(TRIM(name)));

CREATE INDEX IF NOT EXISTS idx_fee_policies_scope_active_validity
    ON fee_policies (store_id, is_active, valid_from, valid_to);

-- 3. promo_codes: scope-aware case-insensitive uniqueness (GLOBAL vs STORE)
DROP INDEX IF EXISTS uq_promo_codes_code_upper;

CREATE UNIQUE INDEX IF NOT EXISTS uq_promo_codes_global_code_upper
    ON promo_codes (UPPER(code))
    WHERE scope = 'GLOBAL';

CREATE UNIQUE INDEX IF NOT EXISTS uq_promo_codes_store_code_upper
    ON promo_codes (store_id, UPPER(code))
    WHERE scope = 'STORE';
