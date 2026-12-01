package com.jaldishop.backend.claimsbook.application.dto;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record AdminClaimSummaryResponse(
        UUID id,
        String claimCode,
        String fullName,
        String documentType,
        String documentNumber,
        String email,
        String goodType,
        BigDecimal claimedAmount,
        String orderNumber,
        String storeName,
        ClaimType claimType,
        ClaimStatus status,
        Instant submittedAt,
        LocalDate maxResponseDate,
        int remainingBusinessDays,
        Instant respondedAt
) {}
