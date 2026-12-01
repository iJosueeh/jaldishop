package com.jaldishop.backend.billing.infrastructure.adapter;

import com.jaldishop.backend.billing.domain.model.FeePolicy;
import com.jaldishop.backend.billing.domain.repository.FeePolicyRepository;
import com.jaldishop.backend.identity.application.port.PlatformSettingsProvider;
import com.jaldishop.backend.identity.domain.model.PlatformSettings;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PlatformFeePolicyAdapterTest {

    @Mock
    private FeePolicyRepository feePolicyRepository;

    @Mock
    private PlatformSettingsProvider platformSettingsProvider;

    @Test
    @DisplayName("Prioriza política activa vigente de tienda sobre política global")
    void shouldPreferStorePolicyOverGlobal() {
        UUID storeId = UUID.randomUUID();
        FeePolicy storePolicy = new FeePolicy(
                "STORE_VIP", "VIP", storeId,
                new BigDecimal("0.0150"), new BigDecimal("0.0100"),
                new BigDecimal("0.50"), new BigDecimal("40.00"), new BigDecimal("0.1800"),
                true, null, null, null, null
        );
        when(feePolicyRepository.findEffectiveForStore(eq(storeId), any())).thenReturn(Optional.of(storePolicy));

        PlatformFeePolicyAdapter adapter = new PlatformFeePolicyAdapter(feePolicyRepository, platformSettingsProvider);
        FeePolicy resolved = adapter.getEffectivePolicy(storeId);

        assertThat(resolved.id()).isEqualTo("STORE_VIP");
        assertThat(resolved.merchantTakeRatePct()).isEqualByComparingTo("0.0150");
    }

    @Test
    @DisplayName("Usa política global si tienda no tiene política específica")
    void shouldFallbackToGlobalPolicy() {
        UUID storeId = UUID.randomUUID();
        FeePolicy globalPolicy = new FeePolicy(
                "DEFAULT_PERU_COMMERCE", "Global", null,
                new BigDecimal("0.0350"), new BigDecimal("0.0200"),
                new BigDecimal("0.90"), new BigDecimal("60.00"), new BigDecimal("0.1800"),
                true, null, null, null, null
        );
        when(feePolicyRepository.findEffectiveForStore(eq(storeId), any())).thenReturn(Optional.empty());
        when(feePolicyRepository.findEffectiveGlobal(any())).thenReturn(Optional.of(globalPolicy));

        PlatformFeePolicyAdapter adapter = new PlatformFeePolicyAdapter(feePolicyRepository, platformSettingsProvider);
        FeePolicy resolved = adapter.getEffectivePolicy(storeId);

        assertThat(resolved.id()).isEqualTo("DEFAULT_PERU_COMMERCE");
    }

    @Test
    @DisplayName("Usa fallback platformSettings si fee_policies no devuelve filas")
    void shouldFallbackToPlatformSettingsWhenNoRows() {
        when(feePolicyRepository.findEffectiveGlobal(any())).thenReturn(Optional.empty());
        when(platformSettingsProvider.getSettings()).thenReturn(
                new PlatformSettings(1, true, false, false, null, new BigDecimal("4.00"), BigDecimal.ZERO, null, 1L, null, null)
        );

        PlatformFeePolicyAdapter adapter = new PlatformFeePolicyAdapter(feePolicyRepository, platformSettingsProvider);
        FeePolicy resolved = adapter.getEffectivePolicy();

        assertThat(resolved.merchantTakeRatePct()).isEqualByComparingTo("0.0400");
    }
}
