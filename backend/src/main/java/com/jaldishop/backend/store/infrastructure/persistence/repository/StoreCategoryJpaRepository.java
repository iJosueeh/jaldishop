package com.jaldishop.backend.store.infrastructure.persistence.repository;

import com.jaldishop.backend.store.infrastructure.persistence.entity.StoreCategoryEntity;
import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface StoreCategoryJpaRepository extends JpaRepository<StoreCategoryEntity, UUID> {

    Optional<StoreCategoryEntity> findBySlug(String slug);

    boolean existsBySlug(String slug);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
    @Query("SELECT sc FROM StoreCategoryEntity sc WHERE sc.id = :id")
    Optional<StoreCategoryEntity> findByIdForUpdate(@Param("id") UUID id);

    @Query("""
            SELECT sc FROM StoreCategoryEntity sc
            WHERE (:status IS NULL OR sc.status = :status)
              AND (:query IS NULL OR :query = ''
                   OR LOWER(sc.name) LIKE LOWER(CONCAT('%', :query, '%'))
                   OR LOWER(sc.slug) LIKE LOWER(CONCAT('%', :query, '%')))
            ORDER BY sc.displayOrder ASC, sc.name ASC
            """)
    List<StoreCategoryEntity> findAllAdmin(
            @Param("query") String query,
            @Param("status") String status
    );

    @Query("SELECT sc FROM StoreCategoryEntity sc WHERE (:status IS NULL OR sc.status = :status) ORDER BY sc.displayOrder ASC, sc.name ASC")
    List<StoreCategoryEntity> findAllByStatusOrderByNameAsc(@Param("status") String status);

    @Query("SELECT COUNT(sc) > 0 FROM StoreCategoryEntity sc WHERE LOWER(TRIM(sc.name)) = LOWER(TRIM(:name))")
    boolean existsByNameIgnoreCase(@Param("name") String name);

    @Query("SELECT COUNT(sc) > 0 FROM StoreCategoryEntity sc WHERE LOWER(TRIM(sc.name)) = LOWER(TRIM(:name)) AND sc.id <> :id")
    boolean existsByNameIgnoreCaseAndIdNot(@Param("name") String name, @Param("id") UUID id);

    @Query("SELECT COUNT(sc) > 0 FROM StoreCategoryEntity sc WHERE LOWER(TRIM(sc.slug)) = LOWER(TRIM(:slug))")
    boolean existsBySlugIgnoreCase(@Param("slug") String slug);

    @Query("SELECT COUNT(sc) > 0 FROM StoreCategoryEntity sc WHERE LOWER(TRIM(sc.slug)) = LOWER(TRIM(:slug)) AND sc.id <> :id")
    boolean existsBySlugIgnoreCaseAndIdNot(@Param("slug") String slug, @Param("id") UUID id);

    @Query(value = "SELECT COUNT(*) FROM store_category_assignments WHERE store_category_id = :categoryId", nativeQuery = true)
    long countAssignedStores(@Param("categoryId") UUID categoryId);

    @Query(value = "SELECT store_category_id, COUNT(*) FROM store_category_assignments GROUP BY store_category_id", nativeQuery = true)
    List<Object[]> countAllAssignedStoresRaw();
}
