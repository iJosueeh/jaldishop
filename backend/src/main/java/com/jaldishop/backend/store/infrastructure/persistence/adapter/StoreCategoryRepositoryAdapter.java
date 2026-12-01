package com.jaldishop.backend.store.infrastructure.persistence.adapter;

import com.jaldishop.backend.store.domain.enums.StoreCategoryStatus;
import com.jaldishop.backend.store.domain.model.StoreCategory;
import com.jaldishop.backend.store.domain.repository.StoreCategoryRepository;
import com.jaldishop.backend.store.infrastructure.persistence.entity.StoreCategoryEntity;
import com.jaldishop.backend.store.infrastructure.persistence.mapper.StoreCategoryPersistenceMapper;
import com.jaldishop.backend.store.infrastructure.persistence.repository.StoreCategoryJpaRepository;
import org.springframework.stereotype.Repository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Repository
public class StoreCategoryRepositoryAdapter implements StoreCategoryRepository {

    private final StoreCategoryJpaRepository jpaRepository;
    private final StoreCategoryPersistenceMapper mapper;

    public StoreCategoryRepositoryAdapter(StoreCategoryJpaRepository jpaRepository, StoreCategoryPersistenceMapper mapper) {
        this.jpaRepository = jpaRepository;
        this.mapper = mapper;
    }

    @Override
    public StoreCategory save(StoreCategory storeCategory) {
        StoreCategoryEntity entity = mapper.toEntity(storeCategory);
        StoreCategoryEntity saved = jpaRepository.save(entity);
        return mapper.toDomain(saved);
    }

    @Override
    public Optional<StoreCategory> findById(UUID id) {
        return jpaRepository.findById(id).map(mapper::toDomain);
    }

    @Override
    public Optional<StoreCategory> findByIdForUpdate(UUID id) {
        return jpaRepository.findByIdForUpdate(id).map(mapper::toDomain);
    }

    @Override
    public Optional<StoreCategory> findBySlug(String slug) {
        return jpaRepository.findBySlug(slug).map(mapper::toDomain);
    }

    @Override
    public List<StoreCategory> findAll() {
        return jpaRepository.findAllByStatusOrderByNameAsc("ACTIVE").stream()
                .map(mapper::toDomain)
                .toList();
    }

    @Override
    public List<StoreCategory> findAllAdmin(String query, StoreCategoryStatus status) {
        String normalizedQuery = query != null ? query.trim() : null;
        String statusStr = status != null ? status.name() : null;
        return jpaRepository.findAllAdmin(normalizedQuery, statusStr).stream()
                .map(mapper::toDomain)
                .toList();
    }

    @Override
    public boolean existsBySlug(String slug) {
        return jpaRepository.existsBySlug(slug);
    }

    @Override
    public boolean existsBySlugIgnoreCase(String slug) {
        return jpaRepository.existsBySlugIgnoreCase(slug);
    }

    @Override
    public boolean existsBySlugIgnoreCaseAndIdNot(String slug, UUID id) {
        return jpaRepository.existsBySlugIgnoreCaseAndIdNot(slug, id);
    }

    @Override
    public boolean existsByNameIgnoreCase(String name) {
        return jpaRepository.existsByNameIgnoreCase(name);
    }

    @Override
    public boolean existsByNameIgnoreCaseAndIdNot(String name, UUID id) {
        return jpaRepository.existsByNameIgnoreCaseAndIdNot(name, id);
    }

    @Override
    public long countAssignedStores(UUID categoryId) {
        return jpaRepository.countAssignedStores(categoryId);
    }

    @Override
    public Map<UUID, Long> countAllAssignedStores() {
        Map<UUID, Long> counts = new HashMap<>();
        for (Object[] row : jpaRepository.countAllAssignedStoresRaw()) {
            if (row != null && row.length >= 2 && row[0] instanceof UUID categoryId && row[1] instanceof Number count) {
                counts.put(categoryId, count.longValue());
            }
        }
        return counts;
    }

    @Override
    public void deleteById(UUID id) {
        jpaRepository.deleteById(id);
    }
}
