ALTER TABLE product_variants
    ADD COLUMN IF NOT EXISTS cost_price_amount NUMERIC(12, 2);

ALTER TABLE product_variants
    ADD CONSTRAINT chk_product_variants_cost_price_non_negative
    CHECK (cost_price_amount IS NULL OR cost_price_amount >= 0);

ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS unit_cost_amount NUMERIC(12, 2);

ALTER TABLE order_items
    ADD CONSTRAINT chk_order_items_unit_cost_non_negative
    CHECK (unit_cost_amount IS NULL OR unit_cost_amount >= 0);
