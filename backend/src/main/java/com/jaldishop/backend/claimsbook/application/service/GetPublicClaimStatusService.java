package com.jaldishop.backend.claimsbook.application.service;

import com.jaldishop.backend.claimsbook.application.dto.PublicClaimStatusResponse;
import com.jaldishop.backend.claimsbook.domain.model.ClaimRecord;
import com.jaldishop.backend.claimsbook.domain.repository.ClaimsBookRepository;
import com.jaldishop.backend.claimsbook.domain.service.BusinessDaysCalculator;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;

@Service
public class GetPublicClaimStatusService {

    private final ClaimsBookRepository repository;
    private final BusinessDaysCalculator businessDaysCalculator;
    private final Clock clock;

    public GetPublicClaimStatusService(
            ClaimsBookRepository repository,
            BusinessDaysCalculator businessDaysCalculator,
            Clock clock
    ) {
        this.repository = repository;
        this.businessDaysCalculator = businessDaysCalculator;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PublicClaimStatusResponse execute(String claimCode, String documentNumber) {
        if (claimCode == null || claimCode.isBlank() || documentNumber == null || documentNumber.isBlank()) {
            throw notFound();
        }

        ClaimRecord record = repository.findByClaimCodeIgnoreCase(claimCode.trim())
                .orElseThrow(GetPublicClaimStatusService::notFound);

        // Uniform 404 prevents claimCode existence enumeration
        if (!record.getDocumentNumber().equalsIgnoreCase(documentNumber.trim())) {
            throw notFound();
        }

        LocalDate todayLima = clock.instant().atZone(BusinessDaysCalculator.LIMA_ZONE).toLocalDate();
        int remaining = businessDaysCalculator.remainingBusinessDays(record.getMaxResponseDate(), todayLima);

        return new PublicClaimStatusResponse(
                record.getClaimCode(),
                record.getStatus(),
                record.getClaimType(),
                record.getGoodType(),
                record.getSubmittedAt(),
                record.getMaxResponseDate(),
                remaining,
                record.getRespondedAt(),
                record.getOfficialResponse()
        );
    }

    private static ResourceNotFoundException notFound() {
        return new ResourceNotFoundException("CLAIMS_BOOK_NOT_FOUND", "No se encontró una hoja de reclamación con los datos proporcionados.");
    }
}
