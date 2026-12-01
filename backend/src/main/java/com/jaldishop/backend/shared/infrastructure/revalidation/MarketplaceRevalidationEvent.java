package com.jaldishop.backend.shared.infrastructure.revalidation;

import java.util.UUID;

public record MarketplaceRevalidationEvent(
        RevalidationType type,
        UUID storeId,
        String storeSlug,
        String productSlug
) {
    public enum RevalidationType {
        STORE_UPDATED,
        PRODUCT_UPDATED,
        STORES_DIRECTORY_UPDATED
    }

    public static MarketplaceRevalidationEvent storeUpdated(UUID storeId, String storeSlug) {
        return new MarketplaceRevalidationEvent(RevalidationType.STORE_UPDATED, storeId, storeSlug, null);
    }

    public static MarketplaceRevalidationEvent productUpdated(UUID storeId, String storeSlug, String productSlug) {
        return new MarketplaceRevalidationEvent(RevalidationType.PRODUCT_UPDATED, storeId, storeSlug, productSlug);
    }

    public static MarketplaceRevalidationEvent storesDirectoryUpdated() {
        return new MarketplaceRevalidationEvent(RevalidationType.STORES_DIRECTORY_UPDATED, null, null, null);
    }
}
