package com.jaldishop.backend.billing.infrastructure.adapter;

import com.jaldishop.backend.billing.application.port.out.FeePolicyProvider;
import com.jaldishop.backend.billing.domain.model.FeePolicy;
import com.jaldishop.backend.billing.domain.repository.FeePolicyRepository;
import com.jaldishop.backend.identity.application.port.PlatformSettingsProvider;
import com.jaldishop.backend.identity.domain.model.PlatformSettings;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Component
public class PlatformFeePolicyAdapter implements FeePolicyProvider {

    private final FeePolicyRepository feePolicyRepository;
    private final PlatformSettingsProvider platformSettingsProvider;

    public PlatformFeePolicyAdapter(PlatformSettingsProvider platformSettingsProvider) {
        this(null, platformSettingsProvider);
    }

    @Autowired
    public PlatformFeePolicyAdapter(
            FeePolicyRepository feePolicyRepository,
            PlatformSettingsProvider platformSettingsProvider
    ) {
        this.feePolicyRepository = feePolicyRepository;
        this.platformSettingsProvider = platformSettingsProvider;
    }

    @Override
    public FeePolicy getEffectivePolicy() {
        return getEffectivePolicy(null);
    }

    @Override
    public FeePolicy getEffectivePolicy(UUID storeId) {
        Instant now = Instant.now();
        if (feePolicyRepository != null) {
            if (storeId != null) {
                Optional<FeePolicy> storePolicy = feePolicyRepository.findEffectiveForStore(storeId, now);
                if (storePolicy.isPresent()) {
                    return storePolicy.get();
                }
            }
            Optional<FeePolicy> globalPolicy = feePolicyRepository.findEffectiveGlobal(now);
            if (globalPolicy.isPresent()) {
                return globalPolicy.get();
            }
        }
        return fallbackFromPlatformSettings();
    }

    private FeePolicy fallbackFromPlatformSettings() {
        if (platformSettingsProvider == null) {
            return FeePolicy.defaultPeruCommerce();
        }
        PlatformSettings settings = platformSettingsProvider.getSettings();
        if (settings == null || settings.marketplaceCommissionRate() == null) {
            return FeePolicy.defaultPeruCommerce();
        }

        BigDecimal takeRatePct = settings.marketplaceCommissionRate()
                .divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);

        BigDecimal cashTakeRatePct = takeRatePct
                .subtract(new BigDecimal("0.0150"))
                .max(BigDecimal.ZERO);

        return new FeePolicy(
                "DEFAULT_PERU_COMMERCE",
                "Política Dinámica de la Plataforma",
                takeRatePct,
                cashTakeRatePct,
                new BigDecimal("0.90"),
                new BigDecimal("60.00"),
                new BigDecimal("0.1800"),
                true
        );
    }
}
