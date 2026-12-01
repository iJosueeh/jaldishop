package com.jaldishop.backend.billing.domain.repository;

import com.jaldishop.backend.billing.domain.model.FeePolicy;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FeePolicyRepository {
    FeePolicy save(FeePolicy policy);
    Optional<FeePolicy> findById(String id);
    Optional<FeePolicy> findByIdForUpdate(String id);
    List<FeePolicy> findAllAdmin(String query, Boolean isActive, String scope);
    Optional<FeePolicy> findEffectiveForStore(UUID storeId, Instant at);
    Optional<FeePolicy> findEffectiveGlobal(Instant at);
    List<FeePolicy> findActiveByScopeForUpdate(UUID storeId);
    boolean existsByIdIgnoreCase(String id);
    boolean existsByNameIgnoreCase(String name);
    boolean existsByNameIgnoreCaseAndIdNot(String name, String id);
    void deleteById(String id);
}
