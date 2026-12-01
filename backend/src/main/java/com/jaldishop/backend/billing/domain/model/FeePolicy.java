package com.jaldishop.backend.billing.domain.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record FeePolicy(
        String id,
        String name,
        UUID storeId,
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
    public FeePolicy(
            String id,
            String name,
            BigDecimal merchantTakeRatePct,
            BigDecimal merchantCashTakeRatePct,
            BigDecimal customerServiceFeeFixed,
            BigDecimal customerServiceFeeThresholdWaive,
            BigDecimal igvRate,
            boolean isActive
    ) {
        this(
                id,
                name,
                null,
                merchantTakeRatePct,
                merchantCashTakeRatePct,
                customerServiceFeeFixed,
                customerServiceFeeThresholdWaive,
                igvRate,
                isActive,
                null,
                null,
                Instant.now(),
                Instant.now()
        );
    }

    public FeePolicy {
        Objects.requireNonNull(id, "Policy id cannot be null");
        Objects.requireNonNull(name, "Policy name cannot be null");
        merchantTakeRatePct = merchantTakeRatePct != null ? merchantTakeRatePct : new BigDecimal("0.0350");
        merchantCashTakeRatePct = merchantCashTakeRatePct != null ? merchantCashTakeRatePct : new BigDecimal("0.0200");
        customerServiceFeeFixed = customerServiceFeeFixed != null ? customerServiceFeeFixed : new BigDecimal("0.90");
        customerServiceFeeThresholdWaive = customerServiceFeeThresholdWaive != null ? customerServiceFeeThresholdWaive : new BigDecimal("60.00");
        igvRate = igvRate != null ? igvRate : new BigDecimal("0.1800");
        if (validFrom != null && validTo != null && !validTo.isAfter(validFrom)) {
            throw new IllegalArgumentException("validTo debe ser posterior a validFrom.");
        }
    }

    public boolean isEffectiveAt(Instant instant) {
        if (!isActive) {
            return false;
        }
        Instant at = instant != null ? instant : Instant.now();
        boolean afterStart = validFrom == null || !at.isBefore(validFrom);
        boolean beforeEnd = validTo == null || !at.isAfter(validTo);
        return afterStart && beforeEnd;
    }

    public static FeePolicy defaultPeruCommerce() {
        return new FeePolicy(
                "DEFAULT_PERU_COMMERCE",
                "Política Estándar Comercios Locales Perú",
                new BigDecimal("0.0350"),
                new BigDecimal("0.0200"),
                new BigDecimal("0.90"),
                new BigDecimal("60.00"),
                new BigDecimal("0.1800"),
                true
        );
    }
}
