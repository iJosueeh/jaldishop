package com.jaldishop.backend.billing.application.service;

import com.jaldishop.backend.billing.domain.model.FeePolicy;
import com.jaldishop.backend.billing.domain.repository.FeePolicyRepository;
import com.jaldishop.backend.billing.web.dto.AdminFeePolicyResponse;
import com.jaldishop.backend.billing.web.dto.UpsertFeePolicyRequest;
import com.jaldishop.backend.identity.application.service.AdminAuditService;
import com.jaldishop.backend.shared.exception.BusinessRuleException;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceConflictException;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import com.jaldishop.backend.shared.security.TextSanitizer;
import com.jaldishop.backend.store.domain.model.Store;
import com.jaldishop.backend.store.domain.repository.StoreRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class ManageFeePolicyService {

    private static final String DEFAULT_POLICY_ID = "DEFAULT_PERU_COMMERCE";
    private static final String TARGET_TYPE = "FEE_POLICY";

    private final FeePolicyRepository repository;
    private final StoreRepository storeRepository;
    private final AdminAuditService auditService;

    public ManageFeePolicyService(
            FeePolicyRepository repository,
            StoreRepository storeRepository,
            AdminAuditService auditService
    ) {
        this.repository = repository;
        this.storeRepository = storeRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<AdminFeePolicyResponse> list(String query, Boolean isActive, String scope) {
        List<FeePolicy> policies = repository.findAllAdmin(query, isActive, scope);
        return policies.stream()
                .map(p -> AdminFeePolicyResponse.fromDomain(p, resolveStoreName(p.storeId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public AdminFeePolicyResponse getById(String id) {
        FeePolicy policy = repository.findById(normalizeId(id))
                .orElseThrow(() -> new ResourceNotFoundException("FEE_POLICY_NOT_FOUND", "Política de tarifas no encontrada."));
        return AdminFeePolicyResponse.fromDomain(policy, resolveStoreName(policy.storeId()));
    }

    @Transactional
    public AdminFeePolicyResponse create(
            UpsertFeePolicyRequest request,
            UUID adminId,
            String ipAddress
    ) {
        if (request.id() == null || request.id().isBlank()) {
            throw new BusinessRuleException("FEE_POLICY_ID_REQUIRED", "El código identificador de la política es obligatorio.");
        }
        String id = normalizeId(request.id());
        String name = TextSanitizer.sanitizePlainText(request.name());
        validateValidityRange(request.validFrom(), request.validTo());

        if (request.storeId() != null && storeRepository.findById(request.storeId()).isEmpty()) {
            throw new ResourceNotFoundException("STORE_NOT_FOUND", "La tienda asociada no existe.");
        }
        if (repository.existsByIdIgnoreCase(id)) {
            throw new ConflictException("FEE_POLICY_ID_EXISTS", "Ya existe una política con ese código.");
        }
        if (repository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("FEE_POLICY_NAME_EXISTS", "Ya existe una política con ese nombre.");
        }

        boolean active = request.isActive() == null || request.isActive();
        if (active) {
            ensureNoActiveOverlap(null, request.storeId(), request.validFrom(), request.validTo());
        }

        Instant now = Instant.now();
        FeePolicy policy = new FeePolicy(
                id,
                name,
                request.storeId(),
                request.merchantTakeRatePct(),
                request.merchantCashTakeRatePct(),
                request.customerServiceFeeFixed(),
                request.customerServiceFeeThresholdWaive(),
                request.igvRate(),
                active,
                request.validFrom(),
                request.validTo(),
                now,
                now
        );
        FeePolicy saved = repository.save(policy);
        auditService.logSuccess(
                adminId,
                null,
                "CREATE_FEE_POLICY",
                TARGET_TYPE,
                auditTargetId(saved.id()),
                ipAddress,
                "Política creada: " + saved.id() + " (storeId=" + saved.storeId() + ", takeRate=" + saved.merchantTakeRatePct() + ")"
        );
        return AdminFeePolicyResponse.fromDomain(saved, resolveStoreName(saved.storeId()));
    }

    @Transactional
    public AdminFeePolicyResponse update(
            String id,
            UpsertFeePolicyRequest request,
            UUID adminId,
            String ipAddress
    ) {
        String normalizedId = normalizeId(id);
        FeePolicy existing = repository.findByIdForUpdate(normalizedId)
                .orElseThrow(() -> new ResourceNotFoundException("FEE_POLICY_NOT_FOUND", "Política de tarifas no encontrada."));

        String name = TextSanitizer.sanitizePlainText(request.name());
        validateValidityRange(request.validFrom(), request.validTo());

        if (request.storeId() != null && storeRepository.findById(request.storeId()).isEmpty()) {
            throw new ResourceNotFoundException("STORE_NOT_FOUND", "La tienda asociada no existe.");
        }
        if (repository.existsByNameIgnoreCaseAndIdNot(name, normalizedId)) {
            throw new ConflictException("FEE_POLICY_NAME_EXISTS", "Ya existe otra política con ese nombre.");
        }

        boolean active = request.isActive() != null ? request.isActive() : existing.isActive();
        if (DEFAULT_POLICY_ID.equals(normalizedId) && !active) {
            throw new BusinessRuleException("DEFAULT_FEE_POLICY_REQUIRED", "La política base DEFAULT_PERU_COMMERCE debe permanecer activa.");
        }
        if (active) {
            ensureNoActiveOverlap(normalizedId, request.storeId(), request.validFrom(), request.validTo());
        }

        FeePolicy updated = new FeePolicy(
                existing.id(),
                name,
                request.storeId(),
                request.merchantTakeRatePct(),
                request.merchantCashTakeRatePct(),
                request.customerServiceFeeFixed(),
                request.customerServiceFeeThresholdWaive(),
                request.igvRate(),
                active,
                request.validFrom(),
                request.validTo(),
                existing.createdAt(),
                Instant.now()
        );
        FeePolicy saved = repository.save(updated);
        auditService.logSuccess(
                adminId,
                null,
                "UPDATE_FEE_POLICY",
                TARGET_TYPE,
                auditTargetId(saved.id()),
                ipAddress,
                "Política actualizada: " + saved.id() + " (storeId=" + saved.storeId() + ", takeRate=" + saved.merchantTakeRatePct() + ")"
        );
        return AdminFeePolicyResponse.fromDomain(saved, resolveStoreName(saved.storeId()));
    }

    @Transactional
    public AdminFeePolicyResponse updateStatus(
            String id,
            boolean isActive,
            UUID adminId,
            String ipAddress
    ) {
        String normalizedId = normalizeId(id);
        FeePolicy existing = repository.findByIdForUpdate(normalizedId)
                .orElseThrow(() -> new ResourceNotFoundException("FEE_POLICY_NOT_FOUND", "Política de tarifas no encontrada."));

        if (DEFAULT_POLICY_ID.equals(normalizedId) && !isActive) {
            throw new BusinessRuleException("DEFAULT_FEE_POLICY_REQUIRED", "La política base DEFAULT_PERU_COMMERCE debe permanecer activa.");
        }
        if (isActive) {
            ensureNoActiveOverlap(normalizedId, existing.storeId(), existing.validFrom(), existing.validTo());
        }

        FeePolicy updated = new FeePolicy(
                existing.id(),
                existing.name(),
                existing.storeId(),
                existing.merchantTakeRatePct(),
                existing.merchantCashTakeRatePct(),
                existing.customerServiceFeeFixed(),
                existing.customerServiceFeeThresholdWaive(),
                existing.igvRate(),
                isActive,
                existing.validFrom(),
                existing.validTo(),
                existing.createdAt(),
                Instant.now()
        );
        FeePolicy saved = repository.save(updated);
        auditService.logSuccess(
                adminId,
                null,
                isActive ? "ACTIVATE_FEE_POLICY" : "DEACTIVATE_FEE_POLICY",
                TARGET_TYPE,
                auditTargetId(saved.id()),
                ipAddress,
                "Estado de política " + saved.id() + " cambiado a " + isActive
        );
        return AdminFeePolicyResponse.fromDomain(saved, resolveStoreName(saved.storeId()));
    }

    @Transactional
    public void delete(String id, UUID adminId, String ipAddress) {
        String normalizedId = normalizeId(id);
        FeePolicy existing = repository.findByIdForUpdate(normalizedId)
                .orElseThrow(() -> new ResourceNotFoundException("FEE_POLICY_NOT_FOUND", "Política de tarifas no encontrada."));

        if (DEFAULT_POLICY_ID.equals(normalizedId)) {
            throw new ResourceConflictException(
                    "FEE_POLICY_IN_USE",
                    "La política base DEFAULT_PERU_COMMERCE no puede eliminarse.",
                    Map.of("suggestedAction", "KEEP_ACTIVE", "policyId", normalizedId)
            );
        }
        if (existing.isActive()) {
            throw new ResourceConflictException(
                    "FEE_POLICY_IN_USE",
                    "No puedes eliminar una política activa. Desactívala primero.",
                    Map.of("suggestedAction", "DEACTIVATE", "policyId", normalizedId, "isActive", true)
            );
        }

        repository.deleteById(normalizedId);
        auditService.logSuccess(
                adminId,
                null,
                "DELETE_FEE_POLICY",
                TARGET_TYPE,
                auditTargetId(normalizedId),
                ipAddress,
                "Política eliminada: " + normalizedId
        );
    }

    private void ensureNoActiveOverlap(String excludeId, UUID storeId, Instant validFrom, Instant validTo) {
        List<FeePolicy> activePeers = repository.findActiveByScopeForUpdate(storeId);
        for (FeePolicy peer : activePeers) {
            if (excludeId != null && excludeId.equals(peer.id())) {
                continue;
            }
            if (DEFAULT_POLICY_ID.equals(peer.id()) && storeId == null) {
                // DEFAULT_PERU_COMMERCE es la política base permanente; políticas globales temporales con ventana acotada pueden convivir,
                // pero dos políticas globales abiertas (sin validFrom/validTo) no deben solaparse.
                if (validFrom != null || validTo != null) {
                    continue;
                }
            }
            if (rangesOverlap(validFrom, validTo, peer.validFrom(), peer.validTo())) {
                throw new ConflictException(
                        "FEE_POLICY_OVERLAP",
                        "Ya existe otra política activa con vigencia solapada para este alcance (" + peer.id() + ")."
                );
            }
        }
    }

    private static boolean rangesOverlap(Instant aStart, Instant aEnd, Instant bStart, Instant bEnd) {
        Instant startA = aStart != null ? aStart : Instant.MIN;
        Instant endA = aEnd != null ? aEnd : Instant.MAX;
        Instant startB = bStart != null ? bStart : Instant.MIN;
        Instant endB = bEnd != null ? bEnd : Instant.MAX;
        return !startA.isAfter(endB) && !startB.isAfter(endA);
    }

    private static void validateValidityRange(Instant validFrom, Instant validTo) {
        if (validFrom != null && validTo != null && !validTo.isAfter(validFrom)) {
            throw new BusinessRuleException("INVALID_VALIDITY_RANGE", "La fecha de fin debe ser posterior a la fecha de inicio.");
        }
    }

    private String resolveStoreName(UUID storeId) {
        if (storeId == null) {
            return null;
        }
        return storeRepository.findById(storeId).map(Store::getName).orElse(null);
    }

    private static String normalizeId(String id) {
        return id.trim().toUpperCase(Locale.ROOT);
    }

    private static UUID auditTargetId(String id) {
        return UUID.nameUUIDFromBytes(id.getBytes(StandardCharsets.UTF_8));
    }
}
