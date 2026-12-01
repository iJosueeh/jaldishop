package com.jaldishop.backend.promo.application.service;

import com.jaldishop.backend.identity.application.service.AdminAuditService;
import com.jaldishop.backend.promo.application.dto.PromoCodeCommand;
import com.jaldishop.backend.promo.domain.enums.DiscountType;
import com.jaldishop.backend.promo.domain.enums.PromoFundingSource;
import com.jaldishop.backend.promo.domain.enums.PromoScope;
import com.jaldishop.backend.promo.domain.model.PromoCode;
import com.jaldishop.backend.promo.domain.repository.PromoCodeRepository;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceConflictException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PromoCodeLifecycleHardeningTest {

    @Mock
    private PromoCodeRepository repository;

    @Mock
    private AdminAuditService auditService;

    private final Clock fixedClock = Clock.fixed(Instant.parse("2026-11-30T12:00:00Z"), ZoneOffset.UTC);

    @Test
    @DisplayName("Admin delete bloquea con 409 PROMO_CODE_IN_USE si usedCount > 0")
    void adminDeleteShouldBlockUsedPromo() {
        ManageAdminPromoCodeService service = new ManageAdminPromoCodeService(repository, fixedClock, auditService);
        UUID promoId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        PromoCode used = new PromoCode(
                promoId, "VERANO10", PromoScope.GLOBAL, PromoFundingSource.PLATFORM, null,
                DiscountType.PERCENTAGE, BigDecimal.TEN, null, null, 100, 3,
                null, null, true, false, false, null, fixedClock.instant(), fixedClock.instant()
        );
        when(repository.findById(promoId)).thenReturn(Optional.of(used));

        assertThatThrownBy(() -> service.delete(promoId, adminId, "127.0.0.1"))
                .isInstanceOf(ResourceConflictException.class)
                .satisfies(ex -> {
                    ResourceConflictException rce = (ResourceConflictException) ex;
                    assertThat(rce.getCode()).isEqualTo("PROMO_CODE_IN_USE");
                    assertThat(rce.getMetadata()).containsEntry("suggestedAction", "DEACTIVATE");
                    assertThat(rce.getMetadata()).containsEntry("usedCount", 3);
                });

        verify(repository, never()).deleteById(any());
    }

    @Test
    @DisplayName("Merchant create permite mismo código que otra tienda pero rechaza si colisiona con GLOBAL")
    void merchantCreateShouldRejectGlobalCodeCollision() {
        ManageMerchantPromoCodeService service = new ManageMerchantPromoCodeService(repository, fixedClock);
        UUID storeId = UUID.randomUUID();
        PromoCodeCommand cmd = new PromoCodeCommand(
                "BLACKFRIDAY", DiscountType.PERCENTAGE, BigDecimal.TEN,
                null, null, null, null, null, true, false, false, null
        );
        when(repository.existsByStoreIdAndCodeIgnoreCase(storeId, "BLACKFRIDAY")).thenReturn(false);
        when(repository.existsGlobalByCodeIgnoreCase("BLACKFRIDAY")).thenReturn(true);

        assertThatThrownBy(() -> service.create(storeId, cmd))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    @DisplayName("Merchant delete bloquea con 409 PROMO_CODE_IN_USE si usedCount > 0")
    void merchantDeleteShouldBlockUsedPromo() {
        ManageMerchantPromoCodeService service = new ManageMerchantPromoCodeService(repository, fixedClock);
        UUID storeId = UUID.randomUUID();
        UUID promoId = UUID.randomUUID();
        PromoCode used = new PromoCode(
                promoId, "TIENDA10", PromoScope.STORE, PromoFundingSource.MERCHANT, storeId,
                DiscountType.PERCENTAGE, BigDecimal.TEN, null, null, 50, 1,
                null, null, true, false, true, null, fixedClock.instant(), fixedClock.instant()
        );
        when(repository.findById(promoId)).thenReturn(Optional.of(used));

        assertThatThrownBy(() -> service.delete(storeId, promoId))
                .isInstanceOf(ResourceConflictException.class)
                .satisfies(ex -> {
                    ResourceConflictException rce = (ResourceConflictException) ex;
                    assertThat(rce.getCode()).isEqualTo("PROMO_CODE_IN_USE");
                    assertThat(rce.getMetadata()).containsEntry("suggestedAction", "DEACTIVATE");
                });

        verify(repository, never()).deleteById(any());
    }

    @Test
    @DisplayName("Admin create registra auditoría con IP")
    void adminCreateShouldAudit() {
        ManageAdminPromoCodeService service = new ManageAdminPromoCodeService(repository, fixedClock, auditService);
        UUID adminId = UUID.randomUUID();
        PromoCodeCommand cmd = new PromoCodeCommand(
                "JALDI20", DiscountType.FIXED_AMOUNT, BigDecimal.valueOf(20),
                BigDecimal.valueOf(80), null, 50, null, null, true, false, false, null
        );
        when(repository.existsGlobalByCodeIgnoreCase("JALDI20")).thenReturn(false);
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var created = service.create(cmd, adminId, "10.0.0.1");

        assertThat(created.code()).isEqualTo("JALDI20");
        verify(auditService).logSuccess(eq(adminId), eq(null), eq("CREATE_GLOBAL_PROMO"),
                eq("PROMO_CODE"), eq(created.id()), eq("10.0.0.1"), any());
    }
}
