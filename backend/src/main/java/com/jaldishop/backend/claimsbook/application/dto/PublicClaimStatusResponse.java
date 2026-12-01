package com.jaldishop.backend.claimsbook.application.dto;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;

import java.time.Instant;
import java.time.LocalDate;

/**
 * Minimal public status projection — intentionally omits sensitive PII (email, phone, address, fullName).
 */
public record PublicClaimStatusResponse(
        String claimCode,
        ClaimStatus status,
        ClaimType claimType,
        ContractedGoodType goodType,
        Instant submittedAt,
        LocalDate maxResponseDate,
        int remainingBusinessDays,
        Instant respondedAt,
        String officialResponse
) {}
