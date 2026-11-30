package com.jaldishop.backend.catalog.application.command;

import com.jaldishop.backend.catalog.domain.model.VariantAttribute;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record UpdateProductVariantCommand(
        UUID variantId,
        UUID storeId,
        UUID productId,
        String presentationName,
        String sku,
        BigDecimal priceAmount,
        BigDecimal costPriceAmount,
        String priceCurrency,
        boolean tracksInventory,
        String status,
        List<VariantAttribute> attributes
) {
    public UpdateProductVariantCommand(
            UUID variantId,
            UUID storeId,
            UUID productId,
            String presentationName,
            String sku,
            BigDecimal priceAmount,
            String priceCurrency,
            boolean tracksInventory,
            String status,
            List<VariantAttribute> attributes
    ) {
        this(variantId, storeId, productId, presentationName, sku, priceAmount, null, priceCurrency, tracksInventory, status, attributes);
    }
}