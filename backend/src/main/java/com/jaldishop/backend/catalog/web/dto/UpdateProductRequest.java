package com.jaldishop.backend.catalog.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public record UpdateProductRequest(
        @NotNull(message = "El ID de la categoría es obligatorio")
        UUID categoryId,

        @NotBlank(message = "El nombre del producto es obligatorio")
        @Size(max = 160, message = "El nombre del producto no debe exceder 160 caracteres")
        String name,

        @Size(max = 180, message = "El slug del producto no debe exceder 180 caracteres")
        String slug,

        String description,

        String imageUrl,

        String status,

        @Size(max = 5, message = "Máximo 5 imágenes por producto")
        List<String> images
) {
    public UpdateProductRequest(
            UUID categoryId,
            String name,
            String slug,
            String description,
            String imageUrl,
            String status
    ) {
        this(categoryId, name, slug, description, imageUrl, status, null);
    }
}
