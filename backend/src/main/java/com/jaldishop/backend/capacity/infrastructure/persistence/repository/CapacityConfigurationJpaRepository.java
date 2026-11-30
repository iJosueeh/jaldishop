package com.jaldishop.backend.capacity.infrastructure.persistence.repository;

import com.jaldishop.backend.capacity.infrastructure.persistence.entity.CapacityConfigurationEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CapacityConfigurationJpaRepository extends JpaRepository<CapacityConfigurationEntity, UUID> {
    List<CapacityConfigurationEntity> findByStoreIdOrderByDayOfWeekAscStartTimeAsc(UUID
                                                                                           storeId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM CapacityConfigurationEntity c WHERE c.id = :id")
    Optional<CapacityConfigurationEntity> findByIdForUpdate(@Param("id") UUID id);

    @Query(value = "SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtext(:storeKey), hashtext(:scopeKey))) AS lock_acquired", nativeQuery = true)
    Integer acquireAdvisoryLock(@Param("storeKey") String storeKey, @Param("scopeKey") String scopeKey);

    @Query(value = """
            SELECT *
            FROM capacity_configurations
            WHERE store_id = :storeId
              AND day_of_week = :dayOfWeek
              AND status = 'ACTIVE'
              AND (CAST(:excludeId AS UUID) IS NULL OR id <> CAST(:excludeId AS UUID))
              AND (
                  CAST(:startTime AS TIME) IS NULL OR CAST(:endTime AS TIME) IS NULL
                  OR start_time IS NULL OR end_time IS NULL
                  OR (start_time < CAST(:endTime AS TIME) AND end_time > CAST(:startTime AS TIME))
              )
            ORDER BY start_time ASC NULLS FIRST
            """, nativeQuery = true)
    List<CapacityConfigurationEntity> findOverlappingActive(
            @Param("storeId") UUID storeId,
            @Param("dayOfWeek") int dayOfWeek,
            @Param("startTime") LocalTime startTime,
            @Param("endTime") LocalTime endTime,
            @Param("excludeId") UUID excludeId);

    @Query(value = """
            SELECT COUNT(*) > 0
            FROM capacity_configurations
            WHERE store_id = :storeId
              AND day_of_week = :dayOfWeek
              AND status = 'ACTIVE'
              AND (CAST(:excludeId AS UUID) IS NULL OR id <> CAST(:excludeId AS UUID))
              AND (
                  CAST(:startTime AS TIME) IS NULL OR CAST(:endTime AS TIME) IS NULL
                  OR start_time IS NULL OR end_time IS NULL
                  OR (start_time < CAST(:endTime AS TIME) AND end_time > CAST(:startTime AS TIME))
              )
            """, nativeQuery = true)
    boolean existsOverlappingByStoreIdAndDayOfWeek(
            @Param("storeId") UUID storeId,
            @Param("dayOfWeek") int dayOfWeek,
            @Param("startTime") LocalTime startTime,
            @Param("endTime") LocalTime endTime,
            @Param("excludeId") UUID excludeId);

    @Query(value = """
            SELECT COUNT(*) > 0 FROM capacity_reservations
            WHERE store_id = :storeId
              AND EXTRACT(ISODOW FROM service_date) = :dayOfWeek
              AND status IN ('ACTIVE', 'PAYMENT_PROTECTED', 'COMMITTED')
              AND (
                  (CAST(:startTime AS TIME) IS NULL AND start_time IS NULL)
                  OR (start_time = CAST(:startTime AS TIME) AND end_time = CAST(:endTime AS TIME))
              )
            """, nativeQuery = true)
    boolean hasActiveOrCommittedReservations(
            @Param("storeId") UUID storeId,
            @Param("dayOfWeek") int dayOfWeek,
            @Param("startTime") LocalTime startTime,
            @Param("endTime") LocalTime endTime);

    @Modifying
    @Query(value = "DELETE FROM capacity_configurations WHERE id = :id AND store_id = :storeId", nativeQuery = true)
    void deleteByIdAndStoreId(@Param("id") UUID id, @Param("storeId") UUID storeId);
}
