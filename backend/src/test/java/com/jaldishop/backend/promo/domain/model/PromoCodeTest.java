package com.jaldishop.backend.promo.domain.model;

import com.jaldishop.backend.promo.domain.enums.DiscountType;
import com.jaldishop.backend.promo.domain.enums.PromoFundingSource;
import com.jaldishop.backend.promo.domain.enums.PromoScope;
import com.jaldishop.backend.shared.exception.BusinessRuleException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PromoCodeTest {

    private static final Instant NOW = Instant.parse("2026-11-30T15:00:00Z");

    @Test
    void allowsStorePromoWithShowInStorefrontEnabled() {
        PromoCode promo = new PromoCode(
                UUID.randomUUID(),
                "CAFE20",
                PromoScope.STORE,
                PromoFundingSource.MERCHANT,
                UUID.randomUUID(),
                DiscountType.PERCENTAGE,
                new BigDecimal("20.00"),
                null,
                null,
                null,
                0,
                null,
                null,
                true,
                false,
                true,
                null,
                NOW,
                NOW
        );

        assertThat(promo.isShowInStorefront()).isTrue();
        assertThat(promo.isShowInBanner()).isFalse();
    }

    @Test
    void forbidsShowInStorefrontOnGlobalPromo() {
        assertThatThrownBy(() -> new PromoCode(
                UUID.randomUUID(),
                "GLOBAL20",
                PromoScope.GLOBAL,
                PromoFundingSource.PLATFORM,
                null,
                DiscountType.PERCENTAGE,
                new BigDecimal("20.00"),
                null,
                null,
                null,
                0,
                null,
                null,
                true,
                false,
                true,
                null,
                NOW,
                NOW
        ))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("tienda");
    }

    @Test
    void clearsShowInStorefrontWhenDeactivated() {
        PromoCode promo = new PromoCode(
                UUID.randomUUID(),
                "CAFE20",
                PromoScope.STORE,
                PromoFundingSource.MERCHANT,
                UUID.randomUUID(),
                DiscountType.PERCENTAGE,
                new BigDecimal("20.00"),
                null,
                null,
                null,
                0,
                null,
                null,
                true,
                false,
                true,
                null,
                NOW,
                NOW
        );

        promo.toggleActive(false, NOW.plusSeconds(60));

        assertThat(promo.isActive()).isFalse();
        assertThat(promo.isShowInStorefront()).isFalse();
    }
}
