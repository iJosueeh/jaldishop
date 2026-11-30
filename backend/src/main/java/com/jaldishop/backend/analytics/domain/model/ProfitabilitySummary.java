package com.jaldishop.backend.analytics.domain.model;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Resumen de rentabilidad estimada (COGS y margen tras comisión) para el comercio.
 * Nunca asume costo 0 para ítems históricos o variantes sin costo registrado.
 */
public record ProfitabilitySummary(
        BigDecimal totalCogs,
        BigDecimal coveredSalesAmount,
        BigDecimal totalProductsSalesAmount,
        BigDecimal allocatedCommissionAmount,
        BigDecimal estimatedProfit,
        BigDecimal marginPct,
        BigDecimal costCoveragePct,
        boolean hasCostData
) {
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    public static ProfitabilitySummary empty() {
        return new ProfitabilitySummary(
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_EVEN),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_EVEN),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_EVEN),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_EVEN),
                null,
                null,
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_EVEN),
                false
        );
    }

    public static ProfitabilitySummary of(
            BigDecimal totalProductsSalesAmount,
            BigDecimal coveredSalesAmount,
            BigDecimal totalCogs,
            BigDecimal allocatedCommissionAmount,
            long coveredItemsCount
    ) {
        BigDecimal safeTotalSales = nonNull(totalProductsSalesAmount).setScale(2, RoundingMode.HALF_EVEN);
        BigDecimal safeCoveredSales = nonNull(coveredSalesAmount).setScale(2, RoundingMode.HALF_EVEN);
        BigDecimal safeCogs = nonNull(totalCogs).setScale(2, RoundingMode.HALF_EVEN);
        BigDecimal safeCommission = nonNull(allocatedCommissionAmount).setScale(2, RoundingMode.HALF_EVEN);

        if (coveredItemsCount <= 0 || safeCoveredSales.compareTo(BigDecimal.ZERO) <= 0) {
            return new ProfitabilitySummary(
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_EVEN),
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_EVEN),
                    safeTotalSales,
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_EVEN),
                    null,
                    null,
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_EVEN),
                    false
            );
        }

        BigDecimal estimatedProfit = safeCoveredSales
                .subtract(safeCommission)
                .subtract(safeCogs)
                .setScale(2, RoundingMode.HALF_EVEN);

        BigDecimal marginPct = estimatedProfit
                .multiply(HUNDRED)
                .divide(safeCoveredSales, 2, RoundingMode.HALF_EVEN);

        BigDecimal costCoveragePct = safeTotalSales.compareTo(BigDecimal.ZERO) > 0
                ? safeCoveredSales.multiply(HUNDRED)
                        .divide(safeTotalSales, 2, RoundingMode.HALF_EVEN)
                        .min(HUNDRED.setScale(2, RoundingMode.HALF_EVEN))
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_EVEN);

        return new ProfitabilitySummary(
                safeCogs,
                safeCoveredSales,
                safeTotalSales,
                safeCommission,
                estimatedProfit,
                marginPct,
                costCoveragePct,
                true
        );
    }

    private static BigDecimal nonNull(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }
}
