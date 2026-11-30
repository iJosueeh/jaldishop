package com.jaldishop.backend.capacity.infrastructure.persistence.adapter;

import com.jaldishop.backend.capacity.domain.model.CapacityException;
import com.jaldishop.backend.capacity.domain.repository.CapacityExceptionRepository;
import com.jaldishop.backend.capacity.infrastructure.persistence.entity.CapacityExceptionEntity;
import com.jaldishop.backend.capacity.infrastructure.persistence.mapper.CapacityExceptionPersistenceMapper;
import com.jaldishop.backend.capacity.infrastructure.persistence.repository.CapacityExceptionJpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Repository
public class CapacityExceptionRepositoryAdapter implements CapacityExceptionRepository {

    private final CapacityExceptionJpaRepository jpaRepository;
    private final CapacityExceptionPersistenceMapper mapper;

    public CapacityExceptionRepositoryAdapter(CapacityExceptionJpaRepository jpaRepository,
                                              CapacityExceptionPersistenceMapper mapper) {
        this.jpaRepository = jpaRepository;
        this.mapper = mapper;
    }

    @Override
    public Optional<CapacityException> findById(UUID id) {
        return jpaRepository.findById(id).map(mapper::toDomain);
    }

    @Override
    public Optional<CapacityException> findByIdForUpdate(UUID id) {
        return jpaRepository.findByIdForUpdate(id).map(mapper::toDomain);
    }

    @Override
    public List<CapacityException> findByStoreId(UUID storeId) {
        return jpaRepository.findByStoreIdOrderByServiceDateDescStartTimeAsc(storeId).stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public List<CapacityException> findByStoreIdAndServiceDate(UUID storeId, LocalDate serviceDate) {
        return jpaRepository.findByStoreIdAndServiceDateOrderByStartTimeAsc(storeId, serviceDate).stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public void acquireDateLock(UUID storeId, LocalDate serviceDate) {
        jpaRepository.acquireAdvisoryLock(storeId.toString(), "exc:" + serviceDate);
    }

    @Override
    public Optional<CapacityException> findFirstOverlappingActive(UUID storeId, LocalDate serviceDate,
                                                                  java.time.LocalTime startTime,
                                                                  java.time.LocalTime endTime,
                                                                  UUID excludeId) {
        return jpaRepository.findOverlappingActive(storeId, serviceDate, startTime, endTime, excludeId)
                .stream()
                .findFirst()
                .map(mapper::toDomain);
    }

    @Override
    public CapacityException save(CapacityException exception) {
        CapacityExceptionEntity entity = mapper.toEntity(exception);
        CapacityExceptionEntity saved = jpaRepository.save(entity);
        return mapper.toDomain(saved);
    }

    @Override
    public boolean hasActiveOrCommittedReservations(UUID storeId, LocalDate serviceDate, java.time.LocalTime startTime, java.time.LocalTime endTime) {
        return jpaRepository.hasActiveOrCommittedReservations(storeId, serviceDate, startTime, endTime);
    }

    @Override
    public void deleteByIdAndStoreId(UUID id, UUID storeId) {
        jpaRepository.deleteByIdAndStoreId(id, storeId);
    }
}
