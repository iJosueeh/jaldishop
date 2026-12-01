package com.jaldishop.backend.promo.application.service;

import com.jaldishop.backend.identity.application.service.AdminAuditService;
import com.jaldishop.backend.promo.application.dto.PromoCodeCommand;
import com.jaldishop.backend.promo.application.dto.PromoCodeResponse;
import com.jaldishop.backend.promo.domain.enums.PromoFundingSource;
import com.jaldishop.backend.promo.domain.enums.PromoScope;
import com.jaldishop.backend.promo.domain.model.PromoCode;
import com.jaldishop.backend.promo.domain.repository.PromoCodeRepository;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceConflictException;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
@Transactional
public class ManageAdminPromoCodeService {

    private static final String TARGET_TYPE = "PROMO_CODE";

    private final PromoCodeRepository repository;
    private final Clock clock;
    private final AdminAuditService auditService;

    public ManageAdminPromoCodeService(PromoCodeRepository repository, Clock clock) {
        this(repository, clock, null);
    }

    @Autowired
    public ManageAdminPromoCodeService(
            PromoCodeRepository repository,
            Clock clock,
            AdminAuditService auditService
    ) {
        this.repository = repository;
        this.clock = clock != null ? clock : Clock.systemUTC();
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<PromoCodeResponse> listAllGlobal() {
        return listAllGlobal(null, null);
    }

    @Transactional(readOnly = true)
    public List<PromoCodeResponse> listAllGlobal(String query, String status) {
        String q = query != null ? query.trim().toLowerCase(Locale.ROOT) : "";
        String st = status != null ? status.trim().toUpperCase(Locale.ROOT) : "";
        return repository.findByScopeOrderByCreatedAtDesc(PromoScope.GLOBAL).stream()
                .filter(p -> q.isEmpty()
                        || p.getCode().toLowerCase(Locale.ROOT).contains(q)
                        || (p.getBannerText() != null && p.getBannerText().toLowerCase(Locale.ROOT).contains(q)))
                .filter(p -> st.isEmpty() || "ALL".equals(st)
                        || ("ACTIVE".equals(st) && p.isActive())
                        || ("INACTIVE".equals(st) && !p.isActive()))
                .map(PromoCodeResponse::fromDomain)
                .toList();
    }

    public PromoCodeResponse create(PromoCodeCommand cmd) {
        return create(cmd, null, null);
    }

    public PromoCodeResponse create(PromoCodeCommand cmd, UUID adminId, String ipAddress) {
        String normalizedCode = PromoCode.normalizeCode(cmd.code());
        if (repository.existsGlobalByCodeIgnoreCase(normalizedCode)) {
            throw new ConflictException("PROMO_CODE_ALREADY_EXISTS", "Ya existe un código promocional global con el código " + normalizedCode + ".");
        }

        Instant now = clock.instant();
        PromoCode promo = new PromoCode(
                UUID.randomUUID(),
                normalizedCode,
                PromoScope.GLOBAL,
                PromoFundingSource.PLATFORM,
                null,
                cmd.discountType(),
                cmd.discountValue(),
                cmd.minOrderAmount(),
                cmd.maxDiscountAmount(),
                cmd.usageLimit(),
                0,
                cmd.startsAt(),
                cmd.endsAt(),
                cmd.active(),
                cmd.showInBanner(),
                false,
                cmd.bannerText(),
                now,
                now
        );

        PromoCode saved = repository.save(promo);
        if (saved.isShowInBanner()) {
            repository.clearAllGlobalBannersExcept(saved.getId(), now);
        }
        audit(adminId, "CREATE_GLOBAL_PROMO", saved.getId(), ipAddress, "Cupón global creado: " + saved.getCode());
        return PromoCodeResponse.fromDomain(saved);
    }

    public PromoCodeResponse update(UUID id, PromoCodeCommand cmd) {
        return update(id, cmd, null, null);
    }

    public PromoCodeResponse update(UUID id, PromoCodeCommand cmd, UUID adminId, String ipAddress) {
        PromoCode promo = loadGlobalOrThrow(id);
        String normalizedCode = PromoCode.normalizeCode(cmd.code());
        if (repository.existsGlobalByCodeIgnoreCaseAndIdNot(normalizedCode, id)) {
            throw new ConflictException("PROMO_CODE_ALREADY_EXISTS", "Ya existe otro código promocional global con el código " + normalizedCode + ".");
        }

        Instant now = clock.instant();
        promo.update(
                normalizedCode,
                cmd.discountType(),
                cmd.discountValue(),
                cmd.minOrderAmount(),
                cmd.maxDiscountAmount(),
                cmd.usageLimit(),
                cmd.startsAt(),
                cmd.endsAt(),
                cmd.active(),
                cmd.showInBanner(),
                false,
                cmd.bannerText(),
                now
        );

        PromoCode saved = repository.save(promo);
        if (saved.isShowInBanner()) {
            repository.clearAllGlobalBannersExcept(saved.getId(), now);
        }
        audit(adminId, "UPDATE_GLOBAL_PROMO", saved.getId(), ipAddress, "Cupón global actualizado: " + saved.getCode());
        return PromoCodeResponse.fromDomain(saved);
    }

    public PromoCodeResponse toggleActive(UUID id, boolean active) {
        return toggleActive(id, active, null, null);
    }

    public PromoCodeResponse toggleActive(UUID id, boolean active, UUID adminId, String ipAddress) {
        PromoCode promo = loadGlobalOrThrow(id);
        promo.toggleActive(active, clock.instant());
        PromoCode saved = repository.save(promo);
        audit(adminId, active ? "ACTIVATE_GLOBAL_PROMO" : "DEACTIVATE_GLOBAL_PROMO", saved.getId(), ipAddress,
                "Cupón global " + saved.getCode() + " active=" + active);
        return PromoCodeResponse.fromDomain(saved);
    }

    public void delete(UUID id) {
        delete(id, null, null);
    }

    public void delete(UUID id, UUID adminId, String ipAddress) {
        PromoCode promo = loadGlobalOrThrow(id);
        if (promo.getUsedCount() > 0) {
            throw new ResourceConflictException(
                    "PROMO_CODE_IN_USE",
                    "Este código promocional ya fue canjeado " + promo.getUsedCount() + " veces y no puede eliminarse. Desactívalo en su lugar.",
                    Map.of(
                            "suggestedAction", "DEACTIVATE",
                            "currentStatus", promo.isActive() ? "ACTIVE" : "INACTIVE",
                            "usedCount", promo.getUsedCount()
                    )
            );
        }
        repository.deleteById(promo.getId());
        audit(adminId, "DELETE_GLOBAL_PROMO", promo.getId(), ipAddress, "Cupón global eliminado: " + promo.getCode());
    }

    private void audit(UUID adminId, String action, UUID targetId, String ipAddress, String details) {
        if (auditService != null) {
            auditService.logSuccess(adminId, null, action, TARGET_TYPE, targetId, ipAddress, details);
        }
    }

    private PromoCode loadGlobalOrThrow(UUID id) {
        PromoCode promo = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Código promocional no encontrado."));
        if (promo.getScope() != PromoScope.GLOBAL) {
            throw new ResourceNotFoundException("Código promocional global no encontrado.");
        }
        return promo;
    }
}
