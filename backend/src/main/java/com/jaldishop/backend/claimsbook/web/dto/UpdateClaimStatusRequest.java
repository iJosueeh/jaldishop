package com.jaldishop.backend.claimsbook.web.dto;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import jakarta.validation.constraints.NotNull;

public record UpdateClaimStatusRequest(
        @NotNull(message = "El estado es obligatorio.")
        ClaimStatus status
) {}
