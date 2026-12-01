package com.jaldishop.backend.store.domain.repository;

import com.jaldishop.backend.store.domain.enums.StoreCategoryStatus;
import com.jaldishop.backend.store.domain.model.StoreCategory;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface StoreCategoryRepository {
    StoreCategory save(StoreCategory storeCategory);
    Optional<StoreCategory> findById(UUID id);
    Optional<StoreCategory> findByIdForUpdate(UUID id);
    Optional<StoreCategory> findBySlug(String slug);
    List<StoreCategory> findAll();
    List<StoreCategory> findAllAdmin(String query, StoreCategoryStatus status);
    boolean existsBySlug(String slug);
    boolean existsBySlugIgnoreCase(String slug);
    boolean existsBySlugIgnoreCaseAndIdNot(String slug, UUID id);
    boolean existsByNameIgnoreCase(String name);
    boolean existsByNameIgnoreCaseAndIdNot(String name, UUID id);
    long countAssignedStores(UUID categoryId);
    Map<UUID, Long> countAllAssignedStores();
    void deleteById(UUID id);
}
