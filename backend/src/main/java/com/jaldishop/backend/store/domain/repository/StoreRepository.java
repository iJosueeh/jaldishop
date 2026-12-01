package com.jaldishop.backend.store.domain.repository;

import com.jaldishop.backend.store.domain.enums.StoreStatus;
import com.jaldishop.backend.store.domain.model.Store;

import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface StoreRepository {
    Store save(Store store);
    Optional<Store> findById(UUID id);
    default Map<UUID, Store> findAllByIds(Collection<UUID> ids) {
        return Collections.emptyMap();
    }
    Optional<Store> findByOwnerUserId(UUID ownerUserId);
    default Optional<Store> findByMerchantUserId(UUID merchantUserId) {
        return findByOwnerUserId(merchantUserId);
    }
    Optional<Store> findBySlug(String slug);
    boolean existsBySlug(String slug);
    boolean existsByOwnerUserId(UUID ownerUserId);
    default boolean existsByMerchantUserId(UUID merchantUserId) {
        return existsByOwnerUserId(merchantUserId);
    }
    List<Store> findAllStores(String query, StoreStatus status);
    default List<Store> findAllStores(String query, StoreStatus status, Integer limit) {
        List<Store> all = findAllStores(query, status);
        if (limit == null || limit <= 0 || all.size() <= limit) {
            return all;
        }
        return all.subList(0, limit);
    }
    Optional<Store> lockByIdForDeletion(UUID storeId);
    boolean hasOperationalHistory(UUID storeId);
    void deleteStore(UUID storeId, UUID ownerUserId);
}
