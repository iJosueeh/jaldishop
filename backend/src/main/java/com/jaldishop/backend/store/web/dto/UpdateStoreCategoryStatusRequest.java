package com.jaldishop.backend.store.web.dto;

import com.jaldishop.backend.store.domain.enums.StoreCategoryStatus;
import jakarta.validation.constraints.NotNull;

public record UpdateStoreCategoryStatusRequest(
        @NotNull(message = "El estado es obligatorio.")
        StoreCategoryStatus status
) {
}
