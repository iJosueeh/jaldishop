package com.jaldishop.backend.analytics.domain.repository;

import com.jaldishop.backend.analytics.domain.model.*;

import java.util.List;
import java.util.UUID;

/**
 * Repositorio de dominio para consultas analíticas agregadas directas a la base de datos.
 * Sigue la convención de repositorio de dominio de los demás módulos de JaldiShop.
 */
public interface AnalyticsRepository {

    CommercialSummary findCommercialSummary(PeriodFilter period, UUID storeId, UUID userId);

    FinancialSummary findFinancialSummary(PeriodFilter period, UUID storeId, UUID userId);

    List<ProductSalesRank> findTopSellingProducts(PeriodFilter period, UUID storeId, UUID userId, int limit);

    List<StorePerformanceRank> findStoreRankings(PeriodFilter period, int limit);

    CapacityDemandSummary findCapacityDemand(PeriodFilter period, UUID storeId);

    CustomerSpendingSummary findCustomerSpending(PeriodFilter period, UUID userId);

    default List<DailyAnalyticsPoint> findMerchantDailySeries(PeriodFilter period, UUID storeId) {
        return List.of();
    }

    default CommissionSummary findMerchantCommissionSummary(PeriodFilter period, UUID storeId) {
        return CommissionSummary.empty();
    }

    default MerchantAnalyticsDistributions findMerchantDistributions(PeriodFilter period, UUID storeId) {
        return MerchantAnalyticsDistributions.empty();
    }

    default PreviousPeriodSummary findMerchantPreviousPeriodSummary(PeriodFilter period, UUID storeId) {
        return PreviousPeriodSummary.empty();
    }

    default ProfitabilitySummary findMerchantProfitabilitySummary(PeriodFilter period, UUID storeId) {
        return ProfitabilitySummary.empty();
    }
}
