package com.jaldishop.backend.promo.application.service;

import com.jaldishop.backend.promo.application.dto.PublicStorePromoResponse;
import com.jaldishop.backend.promo.domain.enums.DiscountType;
import com.jaldishop.backend.promo.domain.enums.PromoFundingSource;
import com.jaldishop.backend.promo.domain.enums.PromoScope;
import com.jaldishop.backend.promo.domain.model.PromoCode;
import com.jaldishop.backend.promo.domain.repository.PromoCodeRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GetPublicStorePromosServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-30T15:00:00Z");

    @Mock
    private PromoCodeRepository repository;

    @Test
    void returnsAllowlistDtosForPublicStorePromos() {
        var service = new GetPublicStorePromosService(repository, Clock.fixed(NOW, ZoneOffset.UTC));
        UUID storeId = UUID.randomUUID();
        Instant endsAt = NOW.plusSeconds(86400);

        PromoCode promo = new PromoCode(
                UUID.randomUUID(),
                "TIENDA15",
                PromoScope.STORE,
                PromoFundingSource.MERCHANT,
                storeId,
                DiscountType.PERCENTAGE,
                new BigDecimal("15.00"),
                new BigDecimal("30.00"),
                new BigDecimal("10.00"),
                100,
                5,
                NOW.minusSeconds(3600),
                endsAt,
                true,
                false,
                true,
                null,
                NOW,
                NOW
        );

        when(repository.findPublicStorePromosBySlug("mi-tienda", NOW)).thenReturn(List.of(promo));

        List<PublicStorePromoResponse> result = service.execute("mi-tienda");

        assertThat(result).hasSize(1);
        PublicStorePromoResponse dto = result.get(0);
        assertThat(dto.code()).isEqualTo("TIENDA15");
        assertThat(dto.discountType()).isEqualTo(DiscountType.PERCENTAGE);
        assertThat(dto.discountValue()).isEqualByComparingTo("15.00");
        assertThat(dto.minOrderAmount()).isEqualByComparingTo("30.00");
        assertThat(dto.maxDiscountAmount()).isEqualByComparingTo("10.00");
        assertThat(dto.endsAt()).isEqualTo(endsAt);
    }

    @Test
    void returnsEmptyListWhenSlugIsBlank() {
        var service = new GetPublicStorePromosService(repository, Clock.fixed(NOW, ZoneOffset.UTC));
        assertThat(service.execute("   ")).isEmpty();
    }
}
