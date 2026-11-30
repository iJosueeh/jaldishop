package com.jaldishop.backend.analytics.domain.model;

import java.math.BigDecimal;
import java.time.LocalDate;

public record DailyAnalyticsPoint(
        LocalDate date,
        BigDecimal grossSales,
        BigDecimal commissions,
        BigDecimal netRevenue,
        long ordersCount
) {
}
