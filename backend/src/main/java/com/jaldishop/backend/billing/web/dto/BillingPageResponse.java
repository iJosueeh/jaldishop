package com.jaldishop.backend.billing.web.dto;

import java.util.List;

public record BillingPageResponse<T>(
        List<T> items,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
    public static <T> BillingPageResponse<T> of(List<T> items, int page, int size, long totalElements) {
        int safeSize = Math.max(1, size);
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / safeSize);
        return new BillingPageResponse<>(items, page, safeSize, totalElements, totalPages);
    }
}
