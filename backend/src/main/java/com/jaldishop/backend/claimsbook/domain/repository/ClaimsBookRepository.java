package com.jaldishop.backend.claimsbook.domain.repository;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ConsumerDocumentType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;
import com.jaldishop.backend.claimsbook.domain.model.ClaimRecord;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;

public interface ClaimsBookRepository {

    long nextCorrelativeForYear(int year);

    ClaimRecord save(ClaimRecord record);

    Optional<ClaimRecord> findById(UUID id);

    Optional<ClaimRecord> findByClaimCodeIgnoreCase(String claimCode);

    Optional<ClaimRecord> findByClientRequestId(UUID clientRequestId);

    Page<ClaimSummaryProjection> searchSummaries(
            ClaimStatus status,
            ClaimType claimType,
            Instant fromInclusive,
            Instant toExclusive,
            String query,
            Pageable pageable
    );

    SlaMetrics computeSlaMetrics(LocalDate today, LocalDate soonThresholdDate);

    /**
     * Streams matching claims in bounded chunks (keyset/paged) for memory-safe CSV export.
     */
    int streamForExport(
            ClaimStatus status,
            ClaimType claimType,
            Instant fromInclusive,
            Instant toExclusive,
            String query,
            int maxRows,
            Consumer<ClaimRecord> consumer
    );

    record ClaimSummaryProjection(
            UUID id,
            String claimCode,
            String fullName,
            ConsumerDocumentType documentType,
            String documentNumber,
            String email,
            ContractedGoodType goodType,
            java.math.BigDecimal claimedAmount,
            String orderNumber,
            String storeName,
            ClaimType claimType,
            ClaimStatus status,
            Instant submittedAt,
            LocalDate maxResponseDate,
            Instant respondedAt
    ) {}

    record SlaMetrics(
            long pendingCount,
            long inReviewCount,
            long dueSoonCount,
            long overdueCount,
            long respondedCount
    ) {}
}
