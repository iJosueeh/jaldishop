package com.jaldishop.backend.claimsbook.application.dto;

public record AdminClaimsSummaryMetricsResponse(
        long pendingCount,
        long inReviewCount,
        long dueSoonCount,
        long overdueCount,
        long respondedCount
) {}
