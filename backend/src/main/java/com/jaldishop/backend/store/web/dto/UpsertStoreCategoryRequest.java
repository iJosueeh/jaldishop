package com.jaldishop.backend.store.web.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpsertStoreCategoryRequest(
        @NotBlank(message = "El nombre de la categoría es obligatorio.")
        @Size(min = 2, max = 120, message = "El nombre debe tener entre 2 y 120 caracteres.")
        String name,

        @NotBlank(message = "El slug es obligatorio.")
        @Size(min = 2, max = 140, message = "El slug debe tener entre 2 y 140 caracteres.")
        @Pattern(
                regexp = "^[a-z0-9]+(?:-[a-z0-9]+)*$",
                message = "El slug solo puede contener minúsculas, números y guiones medios."
        )
        String slug,

        @Size(max = 500, message = "La descripción no puede exceder los 500 caracteres.")
        String description,

        @Min(value = 0, message = "El orden de visualización debe ser mayor o igual a 0.")
        Integer displayOrder
) {
}
