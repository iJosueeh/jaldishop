-- ==============================================================================
-- JaldiShop Migration V56: Encrypt Claims Book PII at Rest (AES-256-GCM)
-- Version: V56__encrypt_claims_book_pii.sql
-- Description:
--   1. Expands PII columns in claims_book to hold AES-256-GCM Base64 ciphertexts.
--   2. Adds HMAC-SHA256 blind index for exact document_number lookup/search.
-- ==============================================================================

ALTER TABLE claims_book
    ALTER COLUMN document_number TYPE VARCHAR(255),
    ALTER COLUMN email TYPE VARCHAR(512),
    ALTER COLUMN phone TYPE VARCHAR(255),
    ALTER COLUMN address TYPE VARCHAR(600),
    ALTER COLUMN parent_name TYPE VARCHAR(512);

ALTER TABLE claims_book
    ADD COLUMN IF NOT EXISTS document_number_blind_index VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_claims_book_doc_blind_index
    ON claims_book (document_number_blind_index)
    WHERE document_number_blind_index IS NOT NULL;
