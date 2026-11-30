package com.jaldishop.backend.capacity.infrastructure.persistence.adapter;

import com.jaldishop.backend.capacity.domain.model.CapacityConfiguration;
import com.jaldishop.backend.capacity.domain.repository.CapacityConfigurationRepository;
import com.jaldishop.backend.capacity.infrastructure.persistence.entity.CapacityConfigurationEntity;
import com.jaldishop.backend.capacity.infrastructure.persistence.mapper.CapacityConfigurationPersistenceMapper;
import com.jaldishop.backend.capacity.infrastructure.persistence.repository.CapacityConfigurationJpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Repository
public class CapacityConfigurationRepositoryAdapter implements CapacityConfigurationRepository {

    private final CapacityConfigurationJpaRepository jpaRepository;
    private final CapacityConfigurationPersistenceMapper mapper;

    public CapacityConfigurationRepositoryAdapter(CapacityConfigurationJpaRepository jpaRepository,
                                                  CapacityConfigurationPersistenceMapper mapper) {
        this.jpaRepository = jpaRepository;
        this.mapper = mapper;
    }

    @Override
    public Optional<CapacityConfiguration> findById(UUID id) {
        return jpaRepository.findById(id).map(mapper::toDomain);
    }

    @Override
    public Optional<CapacityConfiguration> findByIdForUpdate(UUID id) {
        return jpaRepository.findByIdForUpdate(id).map(mapper::toDomain);
    }

    @Override
    public List<CapacityConfiguration> findByStoreId(UUID storeId) {
        return jpaRepository.findByStoreIdOrderByDayOfWeekAscStartTimeAsc(storeId).stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public boolean existsOverlappingByStoreIdAndDayOfWeek(UUID storeId, int dayOfWeek,
                                                          LocalTime startTime, LocalTime endTime,
                                                          UUID excludeId) {
        return jpaRepository.existsOverlappingByStoreIdAndDayOfWeek(
                storeId, dayOfWeek, startTime, endTime, excludeId);
    }

    @Override
    public void acquireDayLock(UUID storeId, int dayOfWeek) {
        jpaRepository.acquireAdvisoryLock(storeId.toString(), "cfg:" + dayOfWeek);
    }

    @Override
    public Optional<CapacityConfiguration> findFirstOverlappingActive(UUID storeId, int dayOfWeek,
                                                                      LocalTime startTime, LocalTime endTime,
                                                                      UUID excludeId) {
        return jpaRepository.findOverlappingActive(storeId, dayOfWeek, startTime, endTime, excludeId)
                .stream()
                .findFirst()
                .map(mapper::toDomain);
    }

    @Override
    public CapacityConfiguration save(CapacityConfiguration config) {
        CapacityConfigurationEntity entity = mapper.toEntity(config);
        CapacityConfigurationEntity saved = jpaRepository.save(entity);
        return mapper.toDomain(saved);
    }

    @Override
    public boolean hasActiveOrCommittedReservations(UUID storeId, int dayOfWeek, LocalTime startTime, LocalTime endTime) {
        return jpaRepository.hasActiveOrCommittedReservations(storeId, dayOfWeek, startTime, endTime);
    }

    @Override
    public void deleteByIdAndStoreId(UUID id, UUID storeId) {
        jpaRepository.deleteByIdAndStoreId(id, storeId);
    }
}
