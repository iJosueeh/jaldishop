package com.jaldishop.backend.billing.infrastructure.persistence.adapter;

import com.jaldishop.backend.billing.domain.model.FeePolicy;
import com.jaldishop.backend.billing.domain.repository.FeePolicyRepository;
import com.jaldishop.backend.billing.infrastructure.persistence.entity.FeePolicyEntity;
import com.jaldishop.backend.billing.infrastructure.persistence.repository.FeePolicyJpaRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class FeePolicyRepositoryAdapter implements FeePolicyRepository {

    private final FeePolicyJpaRepository jpaRepository;

    public FeePolicyRepositoryAdapter(FeePolicyJpaRepository jpaRepository) {
        this.jpaRepository = jpaRepository;
    }

    @Override
    public FeePolicy save(FeePolicy policy) {
        FeePolicyEntity entity = toEntity(policy);
        return toDomain(jpaRepository.save(entity));
    }

    @Override
    public Optional<FeePolicy> findById(String id) {
        return jpaRepository.findById(id).map(this::toDomain);
    }

    @Override
    public Optional<FeePolicy> findByIdForUpdate(String id) {
        return jpaRepository.findByIdForUpdate(id).map(this::toDomain);
    }

    @Override
    public List<FeePolicy> findAllAdmin(String query, Boolean isActive, String scope) {
        String normalizedQuery = query != null ? query.trim() : null;
        String normalizedScope = (scope == null || scope.isBlank()) ? "ALL" : scope.trim().toUpperCase();
        return jpaRepository.findAllAdmin(normalizedQuery, isActive, normalizedScope).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public Optional<FeePolicy> findEffectiveForStore(UUID storeId, Instant at) {
        if (storeId == null) {
            return Optional.empty();
        }
        return jpaRepository.findEffectiveForStore(storeId, at).stream().findFirst().map(this::toDomain);
    }

    @Override
    public Optional<FeePolicy> findEffectiveGlobal(Instant at) {
        return jpaRepository.findEffectiveGlobal(at).stream().findFirst().map(this::toDomain);
    }

    @Override
    public List<FeePolicy> findActiveByScopeForUpdate(UUID storeId) {
        return jpaRepository.findActiveByScopeForUpdate(storeId).stream().map(this::toDomain).toList();
    }

    @Override
    public boolean existsByIdIgnoreCase(String id) {
        return jpaRepository.existsByIdIgnoreCase(id);
    }

    @Override
    public boolean existsByNameIgnoreCase(String name) {
        return jpaRepository.existsByNameIgnoreCase(name);
    }

    @Override
    public boolean existsByNameIgnoreCaseAndIdNot(String name, String id) {
        return jpaRepository.existsByNameIgnoreCaseAndIdNot(name, id);
    }

    @Override
    public void deleteById(String id) {
        jpaRepository.deleteById(id);
    }

    private FeePolicy toDomain(FeePolicyEntity e) {
        return new FeePolicy(
                e.getId(),
                e.getName(),
                e.getStoreId(),
                e.getMerchantTakeRatePct(),
                e.getMerchantCashTakeRatePct(),
                e.getCustomerServiceFeeFixed(),
                e.getCustomerServiceFeeThresholdWaive(),
                e.getIgvRate(),
                e.isActive(),
                e.getValidFrom(),
                e.getValidTo(),
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }

    private FeePolicyEntity toEntity(FeePolicy d) {
        FeePolicyEntity e = new FeePolicyEntity();
        e.setId(d.id());
        e.setName(d.name());
        e.setStoreId(d.storeId());
        e.setMerchantTakeRatePct(d.merchantTakeRatePct());
        e.setMerchantCashTakeRatePct(d.merchantCashTakeRatePct());
        e.setCustomerServiceFeeFixed(d.customerServiceFeeFixed());
        e.setCustomerServiceFeeThresholdWaive(d.customerServiceFeeThresholdWaive());
        e.setIgvRate(d.igvRate());
        e.setActive(d.isActive());
        e.setValidFrom(d.validFrom());
        e.setValidTo(d.validTo());
        e.setCreatedAt(d.createdAt() != null ? d.createdAt() : Instant.now());
        e.setUpdatedAt(d.updatedAt() != null ? d.updatedAt() : Instant.now());
        return e;
    }
}
