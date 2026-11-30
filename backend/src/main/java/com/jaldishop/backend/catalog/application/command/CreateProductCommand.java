package com.jaldishop.backend.catalog.application.command;

import java.util.List;
import java.util.UUID;

public record CreateProductCommand(
        UUID storeId,
        UUID categoryId,
        String name,
        String slug,
        String description,
        String imageUrl,
        List<String> images
) {
    public CreateProductCommand(
            UUID storeId,
            UUID categoryId,
            String name,
            String slug,
            String description,
            String imageUrl
    ) {
        this(storeId, categoryId, name, slug, description, imageUrl, null);
    }
}
