package com.jaldishop.backend.store.web.dto;

import com.jaldishop.backend.store.domain.enums.StoreCategoryStatus;
import com.jaldishop.backend.store.domain.model.StoreCategory;

import java.time.Instant;
import java.util.UUID;

public record AdminStoreCategoryResponse(
        UUID id,
        String name,
        String slug,
        String description,
        int displayOrder,
        StoreCategoryStatus status,
        long assignedStoresCount,
        Instant createdAt,
        Instant updatedAt
) {
    public static AdminStoreCategoryResponse fromDomain(StoreCategory category, long assignedStoresCount) {
        return new AdminStoreCategoryResponse(
                category.getId(),
                category.getName(),
                category.getSlug(),
                category.getDescription(),
                category.getDisplayOrder(),
                category.getStatus(),
                assignedStoresCount,
                category.getCreatedAt(),
                category.getUpdatedAt()
        );
    }
}
