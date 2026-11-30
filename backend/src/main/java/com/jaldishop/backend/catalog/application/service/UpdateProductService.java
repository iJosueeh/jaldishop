package com.jaldishop.backend.catalog.application.service;
import com.jaldishop.backend.catalog.domain.model.*;
import com.jaldishop.backend.catalog.domain.enums.*;
import com.jaldishop.backend.catalog.domain.repository.*;
import com.jaldishop.backend.catalog.application.command.*;
import com.jaldishop.backend.catalog.application.query.*;
import com.jaldishop.backend.catalog.application.util.*;


import com.jaldishop.backend.catalog.domain.repository.CategoryRepository;
import com.jaldishop.backend.catalog.domain.model.Product;
import com.jaldishop.backend.catalog.domain.repository.ProductRepository;
import com.jaldishop.backend.catalog.domain.enums.ProductStatus;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class UpdateProductService {

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;

    public UpdateProductService(ProductRepository productRepository, CategoryRepository categoryRepository) {
        this.productRepository = productRepository;
        this.categoryRepository = categoryRepository;
    }

    public Product execute(UpdateProductCommand command) {
        Product product = productRepository.lockByIdAndStoreIdForUpdate(command.productId(), command.storeId())
                .or(() -> productRepository.findByIdAndStoreId(command.productId(), command.storeId()))
                .orElseThrow(() -> new ResourceNotFoundException("Producto no encontrado o no pertenece a la tienda"));

        if (command.name() == null || command.name().trim().isEmpty()) {
            throw new IllegalArgumentException("El nombre del producto no puede estar vacío");
        }

        // Validar nueva categoría
        categoryRepository.findByIdAndStoreId(command.categoryId(), command.storeId())
                .orElseThrow(() -> new ResourceNotFoundException("Categoría no encontrada o no pertenece a la tienda"));

        String resolvedSlug = (command.slug() != null && !command.slug().isBlank())
                ? SlugUtils.toSlug(command.slug())
                : SlugUtils.toSlug(command.name());

        if (productRepository.existsByStoreIdAndSlugAndIdNot(command.storeId(), resolvedSlug, command.productId())) {
            throw new ConflictException("PRODUCT_SLUG_ALREADY_EXISTS", "Ya existe un producto con el slug '" + resolvedSlug + "' en esta tienda");
        }

        List<String> resolvedImages = ProductImageUrlUtils.resolveForPersistence(command.images(), command.imageUrl());
        String primaryImageUrl;
        if (command.images() != null) {
            primaryImageUrl = resolvedImages.isEmpty() ? null : resolvedImages.get(0);
        } else {
            primaryImageUrl = (command.imageUrl() != null && !command.imageUrl().isBlank())
                    ? resolvedImages.get(0)
                    : command.imageUrl();
        }

        product.update(
                command.categoryId(),
                command.name().trim(),
                resolvedSlug,
                command.description(),
                primaryImageUrl
        );

        if (command.status() != null && !command.status().isBlank()) {
            ProductStatus newStatus = ProductStatus.valueOf(command.status().trim().toUpperCase());
            if (newStatus == ProductStatus.ACTIVE) {
                product.activate();
            } else {
                product.deactivate();
            }
        }

        Product saved = productRepository.save(product);
        if (resolvedImages != null) {
            productRepository.replaceProductImages(saved.getId(), resolvedImages);
        }
        return saved;
    }
}
