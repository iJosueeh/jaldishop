package com.jaldishop.backend.claimsbook.application.dto;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;

import java.time.Instant;
import java.time.LocalDate;

public record ClaimSubmissionResponse(
        String claimCode,
        ClaimStatus status,
        Instant submittedAt,
        LocalDate maxResponseDate,
        boolean idempotentReplay
) {}
