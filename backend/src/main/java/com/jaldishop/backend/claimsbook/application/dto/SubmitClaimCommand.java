package com.jaldishop.backend.claimsbook.application.dto;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ConsumerDocumentType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;

import java.math.BigDecimal;
import java.util.UUID;

public record SubmitClaimCommand(
        UUID clientRequestId,
        String fullName,
        ConsumerDocumentType documentType,
        String documentNumber,
        String email,
        String phone,
        String address,
        String department,
        String province,
        String district,
        boolean isMinor,
        String parentName,
        ContractedGoodType goodType,
        BigDecimal claimedAmount,
        String orderNumber,
        String storeName,
        String goodDescription,
        ClaimType claimType,
        String claimDetail,
        String consumerRequest,
        boolean acceptTerms
) {}
