package com.jaldishop.backend.analytics.domain.model;

import java.util.List;
import java.util.UUID;

/**
 * Reporte analítico completo para el rol MERCHANT.
 */
public record MerchantAnalyticsReport(
        UUID storeId,
        PeriodFilter period,
        CommercialSummary commercial,
        FinancialSummary financial,
        List<ProductSalesRank> topProducts,
        CapacityDemandSummary capacityDemand,
        List<DailyAnalyticsPoint> dailySeries,
        CommissionSummary commissions,
        MerchantAnalyticsDistributions distributions,
        PreviousPeriodSummary previousPeriod,
        ProfitabilitySummary profitability
) {
    public MerchantAnalyticsReport(
            UUID storeId,
            PeriodFilter period,
            CommercialSummary commercial,
            FinancialSummary financial,
            List<ProductSalesRank> topProducts,
            CapacityDemandSummary capacityDemand,
            List<DailyAnalyticsPoint> dailySeries,
            CommissionSummary commissions,
            MerchantAnalyticsDistributions distributions,
            PreviousPeriodSummary previousPeriod
    ) {
        this(
                storeId,
                period,
                commercial,
                financial,
                topProducts,
                capacityDemand,
                dailySeries,
                commissions,
                distributions,
                previousPeriod,
                ProfitabilitySummary.empty()
        );
    }

    public MerchantAnalyticsReport(
            UUID storeId,
            PeriodFilter period,
            CommercialSummary commercial,
            FinancialSummary financial,
            List<ProductSalesRank> topProducts,
            CapacityDemandSummary capacityDemand
    ) {
        this(
                storeId,
                period,
                commercial,
                financial,
                topProducts,
                capacityDemand,
                List.of(),
                CommissionSummary.empty(),
                MerchantAnalyticsDistributions.empty(),
                PreviousPeriodSummary.empty(),
                ProfitabilitySummary.empty()
        );
    }
}
