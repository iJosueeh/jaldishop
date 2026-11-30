package com.jaldishop.backend.identity.web.dto;

import jakarta.validation.constraints.NotBlank;

public record ConfirmEmailChangeRequest(
        @NotBlank(message = "El token de confirmación es obligatorio.")
        String token
) {
}
