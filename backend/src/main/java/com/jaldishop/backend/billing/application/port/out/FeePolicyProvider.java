package com.jaldishop.backend.billing.application.port.out;

import com.jaldishop.backend.billing.domain.model.FeePolicy;

import java.util.UUID;

public interface FeePolicyProvider {
    FeePolicy getEffectivePolicy();

    default FeePolicy getEffectivePolicy(UUID storeId) {
        return getEffectivePolicy();
    }
}
