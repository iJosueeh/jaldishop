package com.jaldishop.backend.analytics.domain.model;

import java.math.BigDecimal;

public record DistributionBucket(
        String key,
        String label,
        long count,
        BigDecimal amount
) {
}
