package com.jaldishop.backend.analytics.web.dto;

import com.jaldishop.backend.analytics.domain.model.CommissionSummary;
import com.jaldishop.backend.analytics.domain.model.DailyAnalyticsPoint;
import com.jaldishop.backend.analytics.domain.model.DistributionBucket;
import com.jaldishop.backend.analytics.domain.model.MerchantAnalyticsDistributions;
import com.jaldishop.backend.analytics.domain.model.MerchantAnalyticsReport;
import com.jaldishop.backend.analytics.domain.model.PreviousPeriodSummary;
import com.jaldishop.backend.analytics.domain.model.ProfitabilitySummary;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record MerchantAnalyticsSummaryResponse(
        UUID storeId,
        PeriodResponse period,
        CommercialSummaryResponse commercial,
        FinancialSummaryResponse financial,
        List<ProductSalesRankResponse> topProducts,
        CapacityDemandSummaryResponse capacityDemand,
        List<DailyAnalyticsPointResponse> dailySeries,
        CommissionSummaryResponse commissions,
        MerchantAnalyticsDistributionsResponse distributions,
        PreviousPeriodSummaryResponse previousPeriod,
        ProfitabilitySummaryResponse profitability
) {
    public static MerchantAnalyticsSummaryResponse from(MerchantAnalyticsReport report) {
        return new MerchantAnalyticsSummaryResponse(
                report.storeId(),
                PeriodResponse.from(report.period()),
                CommercialSummaryResponse.from(report.commercial()),
                FinancialSummaryResponse.from(report.financial()),
                report.topProducts().stream().map(ProductSalesRankResponse::from).toList(),
                CapacityDemandSummaryResponse.from(report.capacityDemand()),
                report.dailySeries() != null
                        ? report.dailySeries().stream().map(DailyAnalyticsPointResponse::from).toList()
                        : List.of(),
                CommissionSummaryResponse.from(report.commissions()),
                MerchantAnalyticsDistributionsResponse.from(report.distributions()),
                PreviousPeriodSummaryResponse.from(report.previousPeriod()),
                ProfitabilitySummaryResponse.from(report.profitability())
        );
    }

    public record DailyAnalyticsPointResponse(
            LocalDate date,
            BigDecimal grossSales,
            BigDecimal commissions,
            BigDecimal netRevenue,
            long ordersCount
    ) {
        static DailyAnalyticsPointResponse from(DailyAnalyticsPoint point) {
            return new DailyAnalyticsPointResponse(
                    point.date(),
                    point.grossSales(),
                    point.commissions(),
                    point.netRevenue(),
                    point.ordersCount()
            );
        }
    }

    public record CommissionSummaryResponse(
            BigDecimal totalCommissions,
            BigDecimal netMerchantRevenue,
            BigDecimal effectiveCommissionRate
    ) {
        static CommissionSummaryResponse from(CommissionSummary summary) {
            CommissionSummary safe = summary != null ? summary : CommissionSummary.empty();
            return new CommissionSummaryResponse(
                    safe.totalCommissions(),
                    safe.netMerchantRevenue(),
                    safe.effectiveCommissionRate()
            );
        }
    }

    public record DistributionBucketResponse(
            String key,
            String label,
            long count,
            BigDecimal amount
    ) {
        static DistributionBucketResponse from(DistributionBucket bucket) {
            return new DistributionBucketResponse(bucket.key(), bucket.label(), bucket.count(), bucket.amount());
        }
    }

    public record MerchantAnalyticsDistributionsResponse(
            List<DistributionBucketResponse> byDeliveryMode,
            List<DistributionBucketResponse> byPaymentMethod,
            List<DistributionBucketResponse> byOrderStatus
    ) {
        static MerchantAnalyticsDistributionsResponse from(MerchantAnalyticsDistributions distributions) {
            MerchantAnalyticsDistributions safe = distributions != null
                    ? distributions
                    : MerchantAnalyticsDistributions.empty();
            return new MerchantAnalyticsDistributionsResponse(
                    safe.byDeliveryMode().stream().map(DistributionBucketResponse::from).toList(),
                    safe.byPaymentMethod().stream().map(DistributionBucketResponse::from).toList(),
                    safe.byOrderStatus().stream().map(DistributionBucketResponse::from).toList()
            );
        }
    }

    public record PreviousPeriodSummaryResponse(
            BigDecimal grossSales,
            BigDecimal netRevenue,
            BigDecimal averageTicket,
            long ordersCount,
            long completedOrdersCount,
            long cancelledOrdersCount,
            BigDecimal totalCommissions
    ) {
        static PreviousPeriodSummaryResponse from(PreviousPeriodSummary summary) {
            PreviousPeriodSummary safe = summary != null ? summary : PreviousPeriodSummary.empty();
            return new PreviousPeriodSummaryResponse(
                    safe.grossSales(),
                    safe.netRevenue(),
                    safe.averageTicket(),
                    safe.ordersCount(),
                    safe.completedOrdersCount(),
                    safe.cancelledOrdersCount(),
                    safe.totalCommissions()
            );
        }
    }

    public record ProfitabilitySummaryResponse(
            BigDecimal totalCogs,
            BigDecimal coveredSalesAmount,
            BigDecimal totalProductsSalesAmount,
            BigDecimal allocatedCommissionAmount,
            BigDecimal estimatedProfit,
            BigDecimal marginPct,
            BigDecimal costCoveragePct,
            boolean hasCostData
    ) {
        static ProfitabilitySummaryResponse from(ProfitabilitySummary summary) {
            ProfitabilitySummary safe = summary != null ? summary : ProfitabilitySummary.empty();
            return new ProfitabilitySummaryResponse(
                    safe.totalCogs(),
                    safe.coveredSalesAmount(),
                    safe.totalProductsSalesAmount(),
                    safe.allocatedCommissionAmount(),
                    safe.estimatedProfit(),
                    safe.marginPct(),
                    safe.costCoveragePct(),
                    safe.hasCostData()
            );
        }
    }
}
