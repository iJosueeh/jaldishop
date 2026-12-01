package com.jaldishop.backend.claimsbook.application.dto;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ConsumerDocumentType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record AdminClaimDetailResponse(
        UUID id,
        String claimCode,
        String fullName,
        ConsumerDocumentType documentType,
        String documentNumber,
        String email,
        String phone,
        String address,
        String department,
        String province,
        String district,
        boolean minor,
        String parentName,
        ContractedGoodType goodType,
        BigDecimal claimedAmount,
        String orderNumber,
        String storeName,
        UUID orderId,
        UUID storeId,
        String goodDescription,
        ClaimType claimType,
        String claimDetail,
        String consumerRequest,
        ClaimStatus status,
        Instant submittedAt,
        LocalDate maxResponseDate,
        int remainingBusinessDays,
        String officialResponse,
        UUID respondedBy,
        String respondedByName,
        Instant respondedAt,
        Instant updatedAt
) {}
