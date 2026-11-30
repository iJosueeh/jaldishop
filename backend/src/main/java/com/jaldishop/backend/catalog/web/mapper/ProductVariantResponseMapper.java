package com.jaldishop.backend.catalog.web.mapper;

import com.jaldishop.backend.catalog.domain.model.ProductVariant;
import com.jaldishop.backend.catalog.web.dto.ProductVariantResponse;
import com.jaldishop.backend.catalog.web.dto.VariantAttributeDto;
import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.List;
import java.util.stream.Collectors;

@Component
public class ProductVariantResponseMapper {

    public ProductVariantResponse toResponse(ProductVariant variant) {
        return toResponse(variant, null, false);
    }

    public ProductVariantResponse toResponse(ProductVariant variant, Integer availableQuantity) {
        return toResponse(variant, availableQuantity, false);
    }

    public ProductVariantResponse toMerchantResponse(ProductVariant variant) {
        return toResponse(variant, null, true);
    }

    public ProductVariantResponse toMerchantResponse(ProductVariant variant, Integer availableQuantity) {
        return toResponse(variant, availableQuantity, true);
    }

    private ProductVariantResponse toResponse(ProductVariant variant, Integer availableQuantity, boolean includeCostPrice) {
        if (variant == null) {
            return null;
        }

        List<VariantAttributeDto> attributeDtos = variant.getAttributes() != null
                ? variant.getAttributes().stream()
                .map(attr -> new VariantAttributeDto(attr.getName(), attr.getValue()))
                .collect(Collectors.toList())
                : Collections.emptyList();

        return new ProductVariantResponse(
                variant.getId(),
                variant.getProductId(),
                variant.getPresentationName(),
                variant.getSku(),
                variant.getPriceAmount(),
                includeCostPrice ? variant.getCostPriceAmount() : null,
                variant.getPriceCurrency(),
                variant.isTracksInventory(),
                variant.isTracksInventory() ? availableQuantity : null,
                variant.getStatus().name(),
                attributeDtos,
                variant.getCreatedAt(),
                variant.getUpdatedAt()
        );
    }
}
