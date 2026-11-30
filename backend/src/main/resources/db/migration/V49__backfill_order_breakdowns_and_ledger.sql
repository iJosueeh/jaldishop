-- ==============================================================================
-- JaldiShop Migration V49: Backfill Order Breakdowns, Ledger & SUNAT Index
-- Version: V49__backfill_order_breakdowns_and_ledger.sql
-- Description:
--   1. Backfills missing order_payment_breakdowns for historical non-cancelled orders.
--   2. Backfills missing merchant_payout_ledgers for historical COMPLETED orders.
--   3. Adds composite index (store_id, issued_at DESC) on fiscal_receipts for fast pagination.
-- ==============================================================================

CREATE INDEX IF NOT EXISTS idx_fiscal_receipts_store_issued
    ON fiscal_receipts (store_id, issued_at DESC);

WITH calc_orders AS (
    SELECT
        o.id AS order_id,
        o.store_id,
        o.user_id,
        o.delivery_mode,
        COALESCE(o.payment_method, 'ONLINE') AS payment_method,
        GREATEST(
            0.00,
            CASE
                WHEN UPPER(COALESCE(o.promo_funding_source, '')) = 'MERCHANT'
                    THEN o.products_subtotal_amount - o.discount_amount
                ELSE o.products_subtotal_amount
            END
        )::NUMERIC(12, 2) AS subtotal_amount,
        (CASE WHEN o.delivery_mode = 'PICKUP' THEN 0.00 ELSE o.delivery_fee_amount END)::NUMERIC(12, 2) AS delivery_fee,
        COALESCE(o.currency, 'PEN') AS currency,
        CASE
            WHEN UPPER(COALESCE(o.payment_method, 'ONLINE')) = 'CASH'
                THEN COALESCE((SELECT merchant_cash_take_rate_pct FROM fee_policies WHERE id = 'DEFAULT_PERU_COMMERCE'), 0.0200)
            ELSE COALESCE((SELECT merchant_take_rate_pct FROM fee_policies WHERE id = 'DEFAULT_PERU_COMMERCE'), 0.0350)
        END AS take_rate,
        COALESCE((SELECT igv_rate FROM fee_policies WHERE id = 'DEFAULT_PERU_COMMERCE'), 0.1800) AS igv_rate,
        o.confirmed_at
    FROM orders o
    WHERE o.status != 'CANCELLED'
      AND NOT EXISTS (SELECT 1 FROM order_payment_breakdowns opb WHERE opb.order_id = o.id)
),
computed_breakdowns AS (
    SELECT
        co.*,
        ROUND(co.subtotal_amount * co.take_rate, 2)::NUMERIC(12, 2) AS comm_base,
        ROUND(ROUND(co.subtotal_amount * co.take_rate, 2) * co.igv_rate, 2)::NUMERIC(12, 2) AS comm_igv
    FROM calc_orders co
)
INSERT INTO order_payment_breakdowns (
    order_id, store_id, user_id, delivery_mode, payment_method,
    subtotal_amount, delivery_fee,
    platform_fee, platform_fee_base, platform_fee_igv,
    merchant_commission_base, merchant_commission_igv, merchant_commission_total,
    total_paid_by_customer, merchant_net_amount, gateway_fee_estimated,
    currency, fee_policy_id, created_at
)
SELECT
    cb.order_id,
    cb.store_id,
    cb.user_id,
    cb.delivery_mode,
    cb.payment_method,
    cb.subtotal_amount,
    cb.delivery_fee,
    0.00,
    0.00,
    0.00,
    cb.comm_base,
    cb.comm_igv,
    (cb.comm_base + cb.comm_igv)::NUMERIC(12, 2),
    (cb.subtotal_amount + cb.delivery_fee)::NUMERIC(12, 2),
    (cb.subtotal_amount + cb.delivery_fee - (cb.comm_base + cb.comm_igv))::NUMERIC(12, 2),
    0.00,
    cb.currency,
    CASE WHEN EXISTS (SELECT 1 FROM fee_policies WHERE id = 'DEFAULT_PERU_COMMERCE') THEN 'DEFAULT_PERU_COMMERCE' ELSE NULL END,
    cb.confirmed_at
FROM computed_breakdowns cb
ON CONFLICT (order_id) DO NOTHING;

-- Backfill de créditos/débitos en merchant_payout_ledgers para órdenes COMPLETED sin asientos
WITH completed_missing AS (
    SELECT
        o.id AS order_id,
        o.store_id,
        o.order_number,
        opb.subtotal_amount,
        opb.delivery_fee,
        opb.merchant_commission_total,
        opb.currency,
        COALESCE(
            (SELECT SUM(mpl.credit_amount - mpl.debit_amount) FROM merchant_payout_ledgers mpl WHERE mpl.store_id = o.store_id),
            0.00
        ) AS base_balance
    FROM orders o
    JOIN order_payment_breakdowns opb ON opb.order_id = o.id
    WHERE o.status = 'COMPLETED'
      AND NOT EXISTS (
          SELECT 1 FROM merchant_payout_ledgers mpl WHERE mpl.idempotency_key = 'SALE_' || o.id::text
      )
),
ledger_rows AS (
    SELECT
        cm.store_id,
        cm.order_id,
        'SALE_CREDIT'::varchar(30) AS entry_type,
        0.00::numeric(12, 2) AS debit_amount,
        cm.subtotal_amount AS credit_amount,
        (cm.base_balance + SUM(cm.subtotal_amount + cm.delivery_fee - cm.merchant_commission_total) OVER (
            PARTITION BY cm.store_id ORDER BY cm.order_id
        ) - cm.delivery_fee + cm.merchant_commission_total)::numeric(12, 2) AS balance_after,
        cm.currency,
        'Venta completada Orden ' || cm.order_number AS reference_note,
        'SALE_' || cm.order_id::text AS idempotency_key
    FROM completed_missing cm
    UNION ALL
    SELECT
        cm.store_id,
        cm.order_id,
        'DELIVERY_CREDIT'::varchar(30),
        0.00::numeric(12, 2),
        cm.delivery_fee,
        (cm.base_balance + SUM(cm.subtotal_amount + cm.delivery_fee - cm.merchant_commission_total) OVER (
            PARTITION BY cm.store_id ORDER BY cm.order_id
        ) + cm.merchant_commission_total)::numeric(12, 2),
        cm.currency,
        'Delivery propio Orden ' || cm.order_number,
        'DELIVERY_' || cm.order_id::text
    FROM completed_missing cm
    WHERE cm.delivery_fee > 0
    UNION ALL
    SELECT
        cm.store_id,
        cm.order_id,
        'COMMISSION_DEBIT'::varchar(30),
        cm.merchant_commission_total,
        0.00::numeric(12, 2),
        (cm.base_balance + SUM(cm.subtotal_amount + cm.delivery_fee - cm.merchant_commission_total) OVER (
            PARTITION BY cm.store_id ORDER BY cm.order_id
        ))::numeric(12, 2),
        cm.currency,
        'Comisión plataforma Orden ' || cm.order_number,
        'COMM_' || cm.order_id::text
    FROM completed_missing cm
    WHERE cm.merchant_commission_total > 0
)
INSERT INTO merchant_payout_ledgers (
    store_id, order_id, entry_type, debit_amount, credit_amount, balance_after, currency, reference_note, idempotency_key
)
SELECT store_id, order_id, entry_type, debit_amount, credit_amount, balance_after, currency, reference_note, idempotency_key
FROM ledger_rows
ON CONFLICT (idempotency_key) DO NOTHING;
