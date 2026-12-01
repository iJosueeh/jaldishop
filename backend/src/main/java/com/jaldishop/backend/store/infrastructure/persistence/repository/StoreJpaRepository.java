package com.jaldishop.backend.store.infrastructure.persistence.repository;

import com.jaldishop.backend.store.domain.enums.StoreStatus;
import com.jaldishop.backend.store.infrastructure.persistence.entity.StoreEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface StoreJpaRepository extends JpaRepository<StoreEntity, UUID> {

    @Override
    @EntityGraph(attributePaths = "categories")
    Optional<StoreEntity> findById(UUID id);

    @EntityGraph(attributePaths = "categories")
    Optional<StoreEntity> findByOwnerUserId(UUID ownerUserId);

    default Optional<StoreEntity> findByMerchantUserId(UUID merchantUserId) {
        return findByOwnerUserId(merchantUserId);
    }

    @EntityGraph(attributePaths = "categories")
    Optional<StoreEntity> findBySlug(String slug);

    boolean existsBySlug(String slug);
    boolean existsByOwnerUserId(UUID ownerUserId);

    default boolean existsByMerchantUserId(UUID merchantUserId) {
        return existsByOwnerUserId(merchantUserId);
    }

    @EntityGraph(attributePaths = "categories")
    // LOCATE keeps %, _ and backslash literal, without a second escaping convention.
    @Query("""
            SELECT s FROM StoreEntity s
            WHERE (:status IS NULL OR s.status = :status)
              AND (:query IS NULL OR :query = ''
                OR LOCATE(LOWER(CAST(FUNCTION('public.unaccent', :query) AS String)),
                          LOWER(CAST(FUNCTION('public.unaccent', s.name) AS String))) > 0
                OR LOCATE(LOWER(CAST(FUNCTION('public.unaccent', :query) AS String)),
                          LOWER(CAST(FUNCTION('public.unaccent', s.slug) AS String))) > 0)
            ORDER BY s.createdAt DESC
            """)
    List<StoreEntity> searchStores(
            @Param("query") String query,
            @Param("status") StoreStatus status
    );

    @EntityGraph(attributePaths = "categories")
    @Query("""
            SELECT s FROM StoreEntity s
            WHERE (:status IS NULL OR s.status = :status)
              AND (:query IS NULL OR :query = ''
                OR LOCATE(LOWER(CAST(FUNCTION('public.unaccent', :query) AS String)),
                          LOWER(CAST(FUNCTION('public.unaccent', s.name) AS String))) > 0
                OR LOCATE(LOWER(CAST(FUNCTION('public.unaccent', :query) AS String)),
                          LOWER(CAST(FUNCTION('public.unaccent', s.slug) AS String))) > 0)
            ORDER BY s.createdAt DESC
            """)
    List<StoreEntity> searchStores(
            @Param("query") String query,
            @Param("status") StoreStatus status,
            Pageable pageable
    );

    @Modifying
    @Query(value = "SET LOCAL lock_timeout = '2s'", nativeQuery = true)
    void applyShortLockTimeout();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM StoreEntity s WHERE s.id = :storeId")
    Optional<StoreEntity> findByIdForUpdate(@Param("storeId") UUID storeId);

    @Query(value = """
            SELECT (
                (SELECT COUNT(*) FROM orders WHERE store_id = :storeId) +
                (SELECT COUNT(*) FROM capacity_reservations WHERE store_id = :storeId) +
                (SELECT COUNT(*) FROM inventory_reservations WHERE variant_id IN (SELECT id FROM product_variants WHERE store_id = :storeId)) +
                (SELECT COUNT(*) FROM merchant_payout_batches WHERE store_id = :storeId) +
                (SELECT COUNT(*) FROM payments WHERE capacity_reservation_id IN (SELECT id FROM capacity_reservations WHERE store_id = :storeId)) +
                (SELECT COUNT(*) FROM reviews WHERE product_id IN (SELECT id FROM products WHERE store_id = :storeId))
            ) > 0
            """, nativeQuery = true)
    boolean hasOperationalHistory(@Param("storeId") UUID storeId);

    @Modifying
    @Query(value = """
            DELETE FROM cart_items WHERE store_id = :storeId;
            DELETE FROM carts WHERE store_id = :storeId;
            DELETE FROM favorites WHERE product_id IN (SELECT id FROM products WHERE store_id = :storeId);
            DELETE FROM promo_codes WHERE store_id = :storeId;
            DELETE FROM product_images WHERE product_id IN (SELECT id FROM products WHERE store_id = :storeId);
            DELETE FROM variant_attributes WHERE variant_id IN (SELECT id FROM product_variants WHERE store_id = :storeId);
            DELETE FROM inventories WHERE variant_id IN (SELECT id FROM product_variants WHERE store_id = :storeId);
            DELETE FROM product_variants WHERE store_id = :storeId;
            DELETE FROM products WHERE store_id = :storeId;
            DELETE FROM categories WHERE store_id = :storeId;
            DELETE FROM capacity_configurations WHERE store_id = :storeId;
            DELETE FROM capacity_exceptions WHERE store_id = :storeId;
            DELETE FROM store_category_assignments WHERE store_id = :storeId;
            DELETE FROM merchant_payout_destinations WHERE store_id = :storeId;
            DELETE FROM store_settings WHERE store_id = :storeId;
            DELETE FROM user_roles WHERE store_id = :storeId;
            DELETE FROM stores WHERE id = :storeId;
            """, nativeQuery = true)
    void deleteStoreAndDraftCatalog(@Param("storeId") UUID storeId);
}
