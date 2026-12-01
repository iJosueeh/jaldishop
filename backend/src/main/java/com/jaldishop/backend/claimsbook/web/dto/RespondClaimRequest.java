package com.jaldishop.backend.claimsbook.web.dto;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RespondClaimRequest(
        @NotBlank(message = "La respuesta oficial es obligatoria.")
        @Size(min = 10, max = 4000, message = "La respuesta oficial debe tener entre 10 y 4000 caracteres.")
        String officialResponse,

        ClaimStatus status
) {}
