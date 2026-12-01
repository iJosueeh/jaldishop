package com.jaldishop.backend.billing.application.service;

import com.jaldishop.backend.billing.domain.model.FeePolicy;
import com.jaldishop.backend.billing.domain.repository.FeePolicyRepository;
import com.jaldishop.backend.billing.web.dto.AdminFeePolicyResponse;
import com.jaldishop.backend.billing.web.dto.UpsertFeePolicyRequest;
import com.jaldishop.backend.identity.application.service.AdminAuditService;
import com.jaldishop.backend.shared.exception.BusinessRuleException;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceConflictException;
import com.jaldishop.backend.store.domain.repository.StoreRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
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
class ManageFeePolicyServiceTest {

    @Mock
    private FeePolicyRepository repository;

    @Mock
    private StoreRepository storeRepository;

    @Mock
    private AdminAuditService auditService;

    @InjectMocks
    private ManageFeePolicyService service;

    private final UUID adminId = UUID.randomUUID();

    @Test
    @DisplayName("create rechaza vigencia inválida donde validTo <= validFrom")
    void shouldRejectInvalidValidityRange() {
        Instant now = Instant.now();
        UpsertFeePolicyRequest req = new UpsertFeePolicyRequest(
                "PROMO_FEE", "Tarifa Promo", null,
                new BigDecimal("0.0250"), new BigDecimal("0.0150"),
                new BigDecimal("0.50"), new BigDecimal("50.00"), new BigDecimal("0.1800"),
                true, now, now.minus(1, ChronoUnit.HOURS)
        );

        assertThatThrownBy(() -> service.create(req, adminId, "127.0.0.1"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("posterior");
    }

    @Test
    @DisplayName("create rechaza política activa solapada en el mismo storeId")
    void shouldRejectOverlappingActiveStorePolicy() {
        UUID storeId = UUID.randomUUID();
        Instant now = Instant.now();
        FeePolicy existing = new FeePolicy(
                "STORE_A_1", "Tarifa A", storeId,
                new BigDecimal("0.0300"), new BigDecimal("0.0200"),
                new BigDecimal("0.90"), new BigDecimal("60.00"), new BigDecimal("0.1800"),
                true, now, now.plus(30, ChronoUnit.DAYS), now, now
        );
        UpsertFeePolicyRequest req = new UpsertFeePolicyRequest(
                "STORE_A_2", "Tarifa A2", storeId,
                new BigDecimal("0.0250"), new BigDecimal("0.0150"),
                new BigDecimal("0.90"), new BigDecimal("60.00"), new BigDecimal("0.1800"),
                true, now.plus(1, ChronoUnit.DAYS), now.plus(15, ChronoUnit.DAYS)
        );

        when(storeRepository.findById(storeId)).thenReturn(Optional.of(org.mockito.Mockito.mock(com.jaldishop.backend.store.domain.model.Store.class)));
        when(repository.existsByIdIgnoreCase("STORE_A_2")).thenReturn(false);
        when(repository.existsByNameIgnoreCase("Tarifa A2")).thenReturn(false);
        when(repository.findActiveByScopeForUpdate(storeId)).thenReturn(List.of(existing));

        assertThatThrownBy(() -> service.create(req, adminId, "127.0.0.1"))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("solapada");
    }

    @Test
    @DisplayName("delete bloquea eliminación de política activa con 409 y sugiere DEACTIVATE")
    void shouldBlockDeleteOnActivePolicy() {
        FeePolicy active = new FeePolicy(
                "CUSTOM_ACTIVE", "Activa", null,
                new BigDecimal("0.0300"), new BigDecimal("0.0200"),
                new BigDecimal("0.90"), new BigDecimal("60.00"), new BigDecimal("0.1800"),
                true, null, null, Instant.now(), Instant.now()
        );
        when(repository.findByIdForUpdate("CUSTOM_ACTIVE")).thenReturn(Optional.of(active));

        assertThatThrownBy(() -> service.delete("custom_active", adminId, "127.0.0.1"))
                .isInstanceOf(ResourceConflictException.class)
                .satisfies(ex -> {
                    ResourceConflictException rce = (ResourceConflictException) ex;
                    assertThat(rce.getCode()).isEqualTo("FEE_POLICY_IN_USE");
                    assertThat(rce.getMetadata()).containsEntry("suggestedAction", "DEACTIVATE");
                });

        verify(repository, never()).deleteById(any());
    }

    @Test
    @DisplayName("create guarda política global válida y registra auditoría")
    void shouldCreateAndAudit() {
        UpsertFeePolicyRequest req = new UpsertFeePolicyRequest(
                "campaign_2026", "Campaña 2026", null,
                new BigDecimal("0.0250"), new BigDecimal("0.0150"),
                new BigDecimal("0.50"), new BigDecimal("50.00"), new BigDecimal("0.1800"),
                true, Instant.now(), Instant.now().plus(7, ChronoUnit.DAYS)
        );
        when(repository.existsByIdIgnoreCase("CAMPAIGN_2026")).thenReturn(false);
        when(repository.existsByNameIgnoreCase("Campaña 2026")).thenReturn(false);
        when(repository.findActiveByScopeForUpdate(null)).thenReturn(List.of(FeePolicy.defaultPeruCommerce()));
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        AdminFeePolicyResponse response = service.create(req, adminId, "10.1.2.3");

        assertThat(response.id()).isEqualTo("CAMPAIGN_2026");
        assertThat(response.merchantTakeRatePct()).isEqualByComparingTo("0.0250");
        verify(auditService).logSuccess(eq(adminId), eq(null), eq("CREATE_FEE_POLICY"),
                eq("FEE_POLICY"), any(), eq("10.1.2.3"), any());
    }
}
