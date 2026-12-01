package com.jaldishop.backend.billing.infrastructure.persistence.repository;

import com.jaldishop.backend.billing.infrastructure.persistence.entity.FeePolicyEntity;
import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FeePolicyJpaRepository extends JpaRepository<FeePolicyEntity, String> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
    @Query("SELECT fp FROM FeePolicyEntity fp WHERE fp.id = :id")
    Optional<FeePolicyEntity> findByIdForUpdate(@Param("id") String id);

    @Query("""
            SELECT fp FROM FeePolicyEntity fp
            WHERE (:isActive IS NULL OR fp.isActive = :isActive)
              AND (:scope = 'ALL'
                   OR (:scope = 'GLOBAL' AND fp.storeId IS NULL)
                   OR (:scope = 'STORE' AND fp.storeId IS NOT NULL))
              AND (:query IS NULL OR :query = ''
                   OR LOWER(fp.id) LIKE LOWER(CONCAT('%', :query, '%'))
                   OR LOWER(fp.name) LIKE LOWER(CONCAT('%', :query, '%')))
            ORDER BY CASE WHEN fp.storeId IS NULL THEN 0 ELSE 1 END ASC, fp.isActive DESC, fp.updatedAt DESC
            """)
    List<FeePolicyEntity> findAllAdmin(
            @Param("query") String query,
            @Param("isActive") Boolean isActive,
            @Param("scope") String scope
    );

    @Query("""
            SELECT fp FROM FeePolicyEntity fp
            WHERE fp.storeId = :storeId
              AND fp.isActive = true
              AND (fp.validFrom IS NULL OR fp.validFrom <= :at)
              AND (fp.validTo IS NULL OR fp.validTo >= :at)
            ORDER BY fp.updatedAt DESC
            """)
    List<FeePolicyEntity> findEffectiveForStore(@Param("storeId") UUID storeId, @Param("at") Instant at);

    @Query("""
            SELECT fp FROM FeePolicyEntity fp
            WHERE fp.storeId IS NULL
              AND fp.isActive = true
              AND (fp.validFrom IS NULL OR fp.validFrom <= :at)
              AND (fp.validTo IS NULL OR fp.validTo >= :at)
            ORDER BY CASE WHEN fp.id = 'DEFAULT_PERU_COMMERCE' THEN 1 ELSE 0 END ASC, fp.updatedAt DESC
            """)
    List<FeePolicyEntity> findEffectiveGlobal(@Param("at") Instant at);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
    @Query("SELECT fp FROM FeePolicyEntity fp WHERE fp.isActive = true AND ((:storeId IS NULL AND fp.storeId IS NULL) OR fp.storeId = :storeId)")
    List<FeePolicyEntity> findActiveByScopeForUpdate(@Param("storeId") UUID storeId);

    @Query("SELECT COUNT(fp) > 0 FROM FeePolicyEntity fp WHERE LOWER(TRIM(fp.id)) = LOWER(TRIM(:id))")
    boolean existsByIdIgnoreCase(@Param("id") String id);

    @Query("SELECT COUNT(fp) > 0 FROM FeePolicyEntity fp WHERE LOWER(TRIM(fp.name)) = LOWER(TRIM(:name))")
    boolean existsByNameIgnoreCase(@Param("name") String name);

    @Query("SELECT COUNT(fp) > 0 FROM FeePolicyEntity fp WHERE LOWER(TRIM(fp.name)) = LOWER(TRIM(:name)) AND fp.id <> :id")
    boolean existsByNameIgnoreCaseAndIdNot(@Param("name") String name, @Param("id") String id);
}
