package com.jaldishop.backend.analytics.domain.model;

import java.util.List;

public record MerchantAnalyticsDistributions(
        List<DistributionBucket> byDeliveryMode,
        List<DistributionBucket> byPaymentMethod,
        List<DistributionBucket> byOrderStatus
) {
    public static MerchantAnalyticsDistributions empty() {
        return new MerchantAnalyticsDistributions(List.of(), List.of(), List.of());
    }
}
