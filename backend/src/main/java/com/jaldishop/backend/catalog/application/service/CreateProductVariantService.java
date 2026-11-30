package com.jaldishop.backend.catalog.application.service;
import com.jaldishop.backend.catalog.domain.model.*;
import com.jaldishop.backend.catalog.domain.enums.*;
import com.jaldishop.backend.catalog.domain.repository.*;
import com.jaldishop.backend.catalog.application.command.*;
import com.jaldishop.backend.catalog.application.query.*;
import com.jaldishop.backend.catalog.application.util.*;


import com.jaldishop.backend.catalog.domain.repository.ProductRepository;
import com.jaldishop.backend.catalog.domain.model.ProductVariant;
import com.jaldishop.backend.catalog.domain.repository.ProductVariantRepository;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

@Service
@Transactional
public class CreateProductVariantService {

    private final ProductVariantRepository variantRepository;
    private final ProductRepository productRepository;

    public CreateProductVariantService(ProductVariantRepository variantRepository, ProductRepository productRepository) {
        this.variantRepository = variantRepository;
        this.productRepository = productRepository;
    }

    public ProductVariant execute(CreateProductVariantCommand command) {
        // Validar pertenencia del producto a la tienda
        productRepository.findByIdAndStoreId(command.productId(), command.storeId())
                .orElseThrow(() -> new ResourceNotFoundException("Producto no encontrado o no pertenece a la tienda"));

        if (command.presentationName() == null || command.presentationName().trim().isEmpty()) {
            throw new IllegalArgumentException("El nombre de la presentación no puede estar vacío");
        }

        if (command.priceAmount() == null || command.priceAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("El precio debe ser mayor a cero");
        }

        // Regla de unicidad de SKU por tienda
        if (command.sku() != null && !command.sku().isBlank()) {
            String trimmedSku = command.sku().trim();
            if (variantRepository.existsByStoreIdAndSku(command.storeId(), trimmedSku)) {
                throw new ConflictException("SKU_ALREADY_EXISTS", "El SKU '" + trimmedSku + "' ya está en uso");
            }
        }

        ProductVariant variant = ProductVariant.create(
                command.productId(),
                command.presentationName().trim(),
                command.sku(),
                command.priceAmount(),
                command.costPriceAmount(),
                command.priceCurrency(),
                command.tracksInventory(),
                command.attributes()
        );

        return variantRepository.save(variant);
    }
}
