package com.jaldishop.backend.analytics.domain.model;

import java.math.BigDecimal;
import java.math.RoundingMode;

public record PreviousPeriodSummary(
        BigDecimal grossSales,
        BigDecimal netRevenue,
        BigDecimal averageTicket,
        long ordersCount,
        long completedOrdersCount,
        long cancelledOrdersCount,
        BigDecimal totalCommissions
) {
    public static PreviousPeriodSummary empty() {
        return new PreviousPeriodSummary(
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                0L,
                0L,
                0L,
                BigDecimal.ZERO
        );
    }

    public static PreviousPeriodSummary of(
            BigDecimal grossSales,
            BigDecimal netRevenue,
            long ordersCount,
            long completedOrdersCount,
            long cancelledOrdersCount,
            BigDecimal totalCommissions
    ) {
        BigDecimal safeGross = grossSales != null ? grossSales : BigDecimal.ZERO;
        BigDecimal safeNet = netRevenue != null ? netRevenue : BigDecimal.ZERO;
        BigDecimal safeCommissions = totalCommissions != null ? totalCommissions : BigDecimal.ZERO;
        BigDecimal avgTicket = ordersCount > 0
                ? safeGross.divide(BigDecimal.valueOf(ordersCount), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        return new PreviousPeriodSummary(
                safeGross,
                safeNet,
                avgTicket,
                ordersCount,
                completedOrdersCount,
                cancelledOrdersCount,
                safeCommissions
        );
    }
}
