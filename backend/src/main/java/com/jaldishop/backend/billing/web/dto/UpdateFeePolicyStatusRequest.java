package com.jaldishop.backend.billing.web.dto;

import jakarta.validation.constraints.NotNull;

public record UpdateFeePolicyStatusRequest(
        @NotNull(message = "El estado activo es obligatorio.")
        Boolean isActive
) {
}
