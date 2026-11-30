-- ===================================================================
-- ARCHIVO: V50__add_location_metadata_to_addresses_and_stores.sql
-- DESCRIPCIÓN: Metadatos de precisión y origen de coordenadas (retrocompatible)
-- ===================================================================

SET lock_timeout = '2s';

ALTER TABLE customer_addresses
    ADD COLUMN IF NOT EXISTS location_accuracy_meters INTEGER,
    ADD COLUMN IF NOT EXISTS location_source VARCHAR(30);

ALTER TABLE customer_addresses
    ADD CONSTRAINT ck_customer_addresses_accuracy
        CHECK (location_accuracy_meters IS NULL OR location_accuracy_meters >= 0),
    ADD CONSTRAINT ck_customer_addresses_source
        CHECK (location_source IS NULL OR location_source IN ('GPS', 'MAP_PIN', 'GEOCODING_SEARCH', 'MANUAL', 'LEGACY')),
    ADD CONSTRAINT ck_customer_addresses_lat_lon_pair
        CHECK ((latitude IS NULL) = (longitude IS NULL));

ALTER TABLE stores
    ADD COLUMN IF NOT EXISTS location_accuracy_meters INTEGER,
    ADD COLUMN IF NOT EXISTS location_source VARCHAR(30);

ALTER TABLE stores
    ADD CONSTRAINT ck_stores_location_accuracy
        CHECK (location_accuracy_meters IS NULL OR location_accuracy_meters >= 0),
    ADD CONSTRAINT ck_stores_location_source
        CHECK (location_source IS NULL OR location_source IN ('GPS', 'MAP_PIN', 'GEOCODING_SEARCH', 'MANUAL', 'LEGACY'));
