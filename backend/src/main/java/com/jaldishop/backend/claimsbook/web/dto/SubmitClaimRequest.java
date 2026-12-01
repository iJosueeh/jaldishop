package com.jaldishop.backend.claimsbook.web.dto;

import com.jaldishop.backend.claimsbook.application.dto.SubmitClaimCommand;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ConsumerDocumentType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.util.UUID;

public record SubmitClaimRequest(
        UUID clientRequestId,

        @NotBlank(message = "Ingresa tu nombre y apellido completo.")
        @Size(min = 3, max = 200, message = "El nombre debe tener entre 3 y 200 caracteres.")
        String fullName,

        @NotNull(message = "Selecciona un tipo de documento.")
        ConsumerDocumentType documentType,

        @NotBlank(message = "El número de documento es obligatorio.")
        @Size(min = 6, max = 20, message = "El número de documento debe tener entre 6 y 20 caracteres.")
        String documentNumber,

        @NotBlank(message = "Ingresa un correo electrónico válido.")
        @Email(message = "El correo electrónico no tiene un formato válido.")
        @Size(max = 254, message = "El correo electrónico es demasiado largo.")
        String email,

        @NotBlank(message = "Ingresa un número telefónico de 9 dígitos.")
        @Pattern(regexp = "^\\d{9}$", message = "El teléfono debe contener exactamente 9 dígitos numéricos.")
        String phone,

        @NotBlank(message = "Ingresa tu dirección domiciliaria completa.")
        @Size(min = 5, max = 300, message = "La dirección debe tener entre 5 y 300 caracteres.")
        String address,

        @NotBlank(message = "Selecciona el departamento.")
        @Size(max = 100)
        String department,

        @NotBlank(message = "Ingresa la provincia.")
        @Size(max = 100)
        String province,

        @NotBlank(message = "Ingresa el distrito.")
        @Size(max = 100)
        String district,

        boolean isMinor,

        @Size(max = 200)
        String parentName,

        @NotNull(message = "Especifica si es un Producto o Servicio.")
        ContractedGoodType goodType,

        @NotNull(message = "Indica el monto reclamado en Soles.")
        @DecimalMin(value = "0.00", message = "El monto reclamado no puede ser negativo.")
        @DecimalMax(value = "999999.99", message = "El monto reclamado excede el máximo permitido.")
        BigDecimal claimedAmount,

        @Size(max = 50)
        String orderNumber,

        @Size(max = 150)
        String storeName,

        @NotBlank(message = "Describe el producto o servicio contratado.")
        @Size(min = 5, max = 500, message = "La descripción debe tener entre 5 y 500 caracteres.")
        String goodDescription,

        @NotNull(message = "Selecciona si corresponde a un Reclamo o Queja.")
        ClaimType claimType,

        @NotBlank(message = "Explica detalladamente los hechos ocurridos.")
        @Size(min = 15, max = 4000, message = "El detalle debe tener entre 15 y 4000 caracteres.")
        String claimDetail,

        @NotBlank(message = "Detalla qué solución concreta solicitas.")
        @Size(min = 10, max = 2000, message = "El pedido concreto debe tener entre 10 y 2000 caracteres.")
        String consumerRequest,

        @AssertTrue(message = "Debes declarar que los datos consignados son verdaderos conforme a ley.")
        boolean acceptTerms
) {
    public SubmitClaimCommand toCommand() {
        return new SubmitClaimCommand(
                clientRequestId,
                fullName,
                documentType,
                documentNumber,
                email,
                phone,
                address,
                department,
                province,
                district,
                isMinor,
                parentName,
                goodType,
                claimedAmount,
                orderNumber,
                storeName,
                goodDescription,
                claimType,
                claimDetail,
                consumerRequest,
                acceptTerms
        );
    }
}
