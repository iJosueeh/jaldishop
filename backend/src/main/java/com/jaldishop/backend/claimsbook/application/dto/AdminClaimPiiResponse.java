package com.jaldishop.backend.claimsbook.application.dto;

public record AdminClaimPiiResponse(
        String fullName,
        String documentNumber,
        String email,
        String phone,
        String address,
        String parentName
) {}
