package com.jaldishop.backend.analytics.domain.model;

import java.math.BigDecimal;
import java.math.RoundingMode;

public record CommissionSummary(
        BigDecimal totalCommissions,
        BigDecimal netMerchantRevenue,
        BigDecimal effectiveCommissionRate
) {
    public static CommissionSummary empty() {
        return new CommissionSummary(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO);
    }

    public static CommissionSummary of(BigDecimal grossSales, BigDecimal totalCommissions, BigDecimal netMerchantRevenue) {
        BigDecimal safeGross = grossSales != null ? grossSales : BigDecimal.ZERO;
        BigDecimal safeCommissions = totalCommissions != null ? totalCommissions : BigDecimal.ZERO;
        BigDecimal safeNet = netMerchantRevenue != null ? netMerchantRevenue : BigDecimal.ZERO;
        BigDecimal rate = safeGross.compareTo(BigDecimal.ZERO) > 0
                ? safeCommissions.multiply(BigDecimal.valueOf(100)).divide(safeGross, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        return new CommissionSummary(safeCommissions, safeNet, rate);
    }
}
