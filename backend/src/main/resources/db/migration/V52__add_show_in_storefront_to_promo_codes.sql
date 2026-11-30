ALTER TABLE promo_codes
    ADD COLUMN show_in_storefront BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE promo_codes
    ADD CONSTRAINT ck_promo_codes_scope_storefront
        CHECK (scope = 'STORE' OR show_in_storefront = FALSE);

CREATE INDEX idx_promo_codes_storefront_public
    ON promo_codes (store_id, updated_at DESC)
    WHERE scope = 'STORE' AND is_active = TRUE AND show_in_storefront = TRUE;
