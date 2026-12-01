package com.jaldishop.backend.billing.web.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record UpsertFeePolicyRequest(
        @Size(min = 3, max = 50, message = "El código de política debe tener entre 3 y 50 caracteres.")
        @Pattern(
                regexp = "^[A-Z0-9_]+$",
                message = "El código solo puede contener mayúsculas, números y guion bajo."
        )
        String id,

        @NotBlank(message = "El nombre de la política es obligatorio.")
        @Size(min = 3, max = 120, message = "El nombre debe tener entre 3 y 120 caracteres.")
        String name,

        UUID storeId,

        @NotNull(message = "La comisión digital es obligatoria.")
        @DecimalMin(value = "0.0000", message = "La comisión digital debe ser >= 0.0000.")
        @DecimalMax(value = "1.0000", message = "La comisión digital debe ser <= 1.0000.")
        BigDecimal merchantTakeRatePct,

        @NotNull(message = "La comisión en efectivo es obligatoria.")
        @DecimalMin(value = "0.0000", message = "La comisión en efectivo debe ser >= 0.0000.")
        @DecimalMax(value = "1.0000", message = "La comisión en efectivo debe ser <= 1.0000.")
        BigDecimal merchantCashTakeRatePct,

        @NotNull(message = "La tarifa fija de servicio es obligatoria.")
        @DecimalMin(value = "0.00", message = "La tarifa fija de servicio debe ser >= 0.00.")
        BigDecimal customerServiceFeeFixed,

        @NotNull(message = "El umbral de exoneración es obligatorio.")
        @DecimalMin(value = "0.00", message = "El umbral de exoneración debe ser >= 0.00.")
        BigDecimal customerServiceFeeThresholdWaive,

        @NotNull(message = "La tasa IGV es obligatoria.")
        @DecimalMin(value = "0.0000", message = "La tasa IGV debe ser >= 0.0000.")
        @DecimalMax(value = "1.0000", message = "La tasa IGV debe ser <= 1.0000.")
        BigDecimal igvRate,

        Boolean isActive,
        Instant validFrom,
        Instant validTo
) {
}
