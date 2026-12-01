package com.jaldishop.backend.billing.web.dto;

import com.jaldishop.backend.billing.domain.model.FeePolicy;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record AdminFeePolicyResponse(
        String id,
        String name,
        UUID storeId,
        String storeName,
        BigDecimal merchantTakeRatePct,
        BigDecimal merchantCashTakeRatePct,
        BigDecimal customerServiceFeeFixed,
        BigDecimal customerServiceFeeThresholdWaive,
        BigDecimal igvRate,
        boolean isActive,
        Instant validFrom,
        Instant validTo,
        Instant createdAt,
        Instant updatedAt
) {
    public static AdminFeePolicyResponse fromDomain(FeePolicy policy, String storeName) {
        return new AdminFeePolicyResponse(
                policy.id(),
                policy.name(),
                policy.storeId(),
                storeName,
                policy.merchantTakeRatePct(),
                policy.merchantCashTakeRatePct(),
                policy.customerServiceFeeFixed(),
                policy.customerServiceFeeThresholdWaive(),
                policy.igvRate(),
                policy.isActive(),
                policy.validFrom(),
                policy.validTo(),
                policy.createdAt(),
                policy.updatedAt()
        );
    }
}
