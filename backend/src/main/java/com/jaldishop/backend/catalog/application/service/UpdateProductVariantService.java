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
import com.jaldishop.backend.catalog.domain.enums.VariantStatus;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class UpdateProductVariantService {

    private final ProductVariantRepository variantRepository;
    private final ProductRepository productRepository;

    public UpdateProductVariantService(ProductVariantRepository variantRepository, ProductRepository productRepository) {
        this.variantRepository = variantRepository;
        this.productRepository = productRepository;
    }

    public ProductVariant execute(UpdateProductVariantCommand command) {
        productRepository.findByIdAndStoreId(command.productId(), command.storeId())
                .orElseThrow(() -> new ResourceNotFoundException("Producto no encontrado o no pertenece a la tienda"));

        ProductVariant variant = variantRepository.findById(command.variantId())
                .orElseThrow(() -> new ResourceNotFoundException("Variante no encontrada"));

        if (!variant.getProductId().equals(command.productId())) {
            throw new IllegalArgumentException("La variante no pertenece al producto especificado");
        }

        if (command.presentationName() == null || command.presentationName().trim().isEmpty()) {
            throw new IllegalArgumentException("El nombre de la presentación no puede estar vacío");
        }

        // Regla de unicidad de SKU por tienda
        if (command.sku() != null && !command.sku().isBlank()) {
            String trimmedSku = command.sku().trim();
            if (variantRepository.existsByStoreIdAndSkuAndIdNot(command.storeId(), trimmedSku, command.variantId())) {
                throw new ConflictException("SKU_ALREADY_EXISTS", "El SKU '" + trimmedSku + "' ya está en uso");
            }
        }

        variant.update(
                command.presentationName().trim(),
                command.sku(),
                command.priceAmount(),
                command.costPriceAmount(),
                command.priceCurrency(),
                command.tracksInventory(),
                command.attributes()
        );

        if (command.status() != null && !command.status().isBlank()) {
            VariantStatus newStatus = VariantStatus.valueOf(command.status().trim().toUpperCase());
            if (newStatus == VariantStatus.ACTIVE) {
                variant.activate();
            } else {
                variant.deactivate();
            }
        }

        return variantRepository.save(variant);
    }
}
