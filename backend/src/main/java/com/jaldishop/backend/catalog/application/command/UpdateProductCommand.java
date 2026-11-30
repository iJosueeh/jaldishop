package com.jaldishop.backend.catalog.application.command;

import java.util.List;
import java.util.UUID;

public record UpdateProductCommand(
        UUID productId,
        UUID storeId,
        UUID categoryId,
        String name,
        String slug,
        String description,
        String imageUrl,
        String status,
        List<String> images
) {
    public UpdateProductCommand(
            UUID productId,
            UUID storeId,
            UUID categoryId,
            String name,
            String slug,
            String description,
            String imageUrl,
            String status
    ) {
        this(productId, storeId, categoryId, name, slug, description, imageUrl, status, null);
    }
}
