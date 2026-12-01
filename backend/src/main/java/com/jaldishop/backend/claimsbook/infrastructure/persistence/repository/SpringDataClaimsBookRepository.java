package com.jaldishop.backend.claimsbook.infrastructure.persistence.repository;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.infrastructure.persistence.entity.ClaimRecordEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

public interface SpringDataClaimsBookRepository
        extends JpaRepository<ClaimRecordEntity, UUID>, JpaSpecificationExecutor<ClaimRecordEntity> {

    Optional<ClaimRecordEntity> findByClaimCodeIgnoreCase(String claimCode);

    Optional<ClaimRecordEntity> findByClientRequestId(UUID clientRequestId);

    @Query(value = """
            SELECT
                COUNT(*) FILTER (WHERE status = 'PENDIENTE') AS pending_count,
                COUNT(*) FILTER (WHERE status = 'EN_REVISION') AS in_review_count,
                COUNT(*) FILTER (WHERE status IN ('PENDIENTE', 'EN_REVISION') AND max_response_date >= :today AND max_response_date <= :soonThreshold) AS due_soon_count,
                COUNT(*) FILTER (WHERE status IN ('PENDIENTE', 'EN_REVISION') AND max_response_date < :today) AS overdue_count,
                COUNT(*) FILTER (WHERE status IN ('RESPONDIDO', 'CERRADO')) AS responded_count
            FROM claims_book
            """, nativeQuery = true)
    SlaMetricsRow computeSlaMetrics(
            @Param("today") LocalDate today,
            @Param("soonThreshold") LocalDate soonThreshold
    );

    interface SlaMetricsRow {
        long getPendingCount();
        long getInReviewCount();
        long getDueSoonCount();
        long getOverdueCount();
        long getRespondedCount();
    }
}
