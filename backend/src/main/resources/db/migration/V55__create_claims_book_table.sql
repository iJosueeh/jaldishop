-- ==============================================================================
-- JaldiShop Migration V55: Virtual Claims Book (Libro de Reclamaciones Virtual)
-- Version: V55__create_claims_book_table.sql
-- Compliance: Ley N° 29571 & D.S. 011-2011-PCM (Perú)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS claims_book_sequences (
    year INTEGER PRIMARY KEY,
    last_correlative BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_claims_book_seq_year CHECK (year >= 2024 AND year <= 2100),
    CONSTRAINT chk_claims_book_seq_nonneg CHECK (last_correlative >= 0)
);

CREATE TABLE IF NOT EXISTS claims_book (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    claim_code VARCHAR(30) NOT NULL UNIQUE,
    client_request_id UUID,

    -- 1. Identificación del Consumidor
    full_name VARCHAR(200) NOT NULL,
    document_type VARCHAR(20) NOT NULL,
    document_number VARCHAR(20) NOT NULL,
    email VARCHAR(254) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    address VARCHAR(300) NOT NULL,
    department VARCHAR(100) NOT NULL,
    province VARCHAR(100) NOT NULL,
    district VARCHAR(100) NOT NULL,
    is_minor BOOLEAN NOT NULL DEFAULT FALSE,
    parent_name VARCHAR(200),

    -- 2. Identificación del Bien Contratado
    good_type VARCHAR(20) NOT NULL,
    claimed_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    order_number VARCHAR(50),
    store_name VARCHAR(150),
    order_id UUID,
    store_id UUID,
    good_description VARCHAR(500) NOT NULL,

    -- 3. Detalle de la Reclamación
    claim_type VARCHAR(20) NOT NULL,
    claim_detail TEXT NOT NULL,
    consumer_request TEXT NOT NULL,
    terms_accepted BOOLEAN NOT NULL,

    -- 4. Gestión y Plazo Legal (15 días hábiles en America/Lima)
    status VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    max_response_date DATE NOT NULL,

    official_response TEXT,
    responded_by UUID,
    responded_by_name VARCHAR(200),
    responded_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_claims_book_doc_type CHECK (document_type IN ('DNI', 'CE', 'PASAPORTE', 'RUC')),
    CONSTRAINT chk_claims_book_good_type CHECK (good_type IN ('PRODUCTO', 'SERVICIO')),
    CONSTRAINT chk_claims_book_claim_type CHECK (claim_type IN ('RECLAMO', 'QUEJA')),
    CONSTRAINT chk_claims_book_status CHECK (status IN ('PENDIENTE', 'EN_REVISION', 'RESPONDIDO', 'CERRADO')),
    CONSTRAINT chk_claims_book_amount_nonneg CHECK (claimed_amount >= 0),
    CONSTRAINT chk_claims_book_terms_accepted CHECK (terms_accepted = TRUE)
);

-- Idempotency guard against double-submits / network retries
CREATE UNIQUE INDEX IF NOT EXISTS uq_claims_book_client_request_id
    ON claims_book (client_request_id)
    WHERE client_request_id IS NOT NULL;

-- Partial index for active SLA monitoring (only open claims)
CREATE INDEX IF NOT EXISTS idx_claims_book_active_sla
    ON claims_book (max_response_date ASC, submitted_at DESC)
    WHERE status IN ('PENDIENTE', 'EN_REVISION');

-- Composite indexes for filtered admin queries
CREATE INDEX IF NOT EXISTS idx_claims_book_status_submitted
    ON claims_book (status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_claims_book_type_submitted
    ON claims_book (claim_type, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_claims_book_submitted_desc
    ON claims_book (submitted_at DESC);

-- Partial index for order-based lookup
CREATE INDEX IF NOT EXISTS idx_claims_book_order_number
    ON claims_book (order_number)
    WHERE order_number IS NOT NULL;
