package com.jaldishop.backend.promo.application.dto;

import com.jaldishop.backend.promo.domain.enums.DiscountType;
import com.jaldishop.backend.promo.domain.model.PromoCode;

import java.math.BigDecimal;
import java.time.Instant;

public record PublicStorePromoResponse(
        String code,
        DiscountType discountType,
        BigDecimal discountValue,
        BigDecimal minOrderAmount,
        BigDecimal maxDiscountAmount,
        Instant endsAt
) {
    public static PublicStorePromoResponse fromDomain(PromoCode promo) {
        return new PublicStorePromoResponse(
                promo.getCode(),
                promo.getDiscountType(),
                promo.getDiscountValue(),
                promo.getMinOrderAmount(),
                promo.getMaxDiscountAmount(),
                promo.getEndsAt()
        );
    }
}
