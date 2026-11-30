package com.jaldishop.backend.catalog.application.service;
import com.jaldishop.backend.catalog.domain.model.*;
import com.jaldishop.backend.catalog.domain.enums.*;
import com.jaldishop.backend.catalog.domain.repository.*;
import com.jaldishop.backend.catalog.application.command.*;
import com.jaldishop.backend.catalog.application.query.*;
import com.jaldishop.backend.catalog.application.service.*;
import com.jaldishop.backend.catalog.application.util.*;


import com.jaldishop.backend.catalog.domain.model.Category;
import com.jaldishop.backend.catalog.domain.repository.CategoryRepository;
import com.jaldishop.backend.catalog.domain.model.Product;
import com.jaldishop.backend.catalog.domain.repository.ProductRepository;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CreateProductServiceTest {

    @Mock
    private ProductRepository productRepository;

    @Mock
    private CategoryRepository categoryRepository;

    @InjectMocks
    private CreateProductService createProductService;

    private UUID storeId;
    private UUID categoryId;

    @BeforeEach
    void setUp() {
        storeId = UUID.randomUUID();
        categoryId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Should create product with auto-generated slug when slug is not provided")
    void shouldCreateProductWithAutoSlug() {
        var command = new CreateProductCommand(storeId, categoryId, "Cheesecake de Fresa", null, "Rico cheesecake", null);
        Category mockCategory = Category.create(storeId, "Tortas", "Desc");

        when(categoryRepository.findByIdAndStoreId(categoryId, storeId)).thenReturn(Optional.of(mockCategory));
        when(productRepository.existsByStoreIdAndSlug(storeId, "cheesecake-de-fresa")).thenReturn(false);
        when(productRepository.save(any(Product.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Product result = createProductService.execute(command);

        assertNotNull(result);
        assertEquals("cheesecake-de-fresa", result.getSlug());
        verify(productRepository).save(any(Product.class));
    }

    @Test
    @DisplayName("Should fail when category does not belong to the store")
    void shouldThrowWhenCategoryDoesNotBelongToStore() {
        var command = new CreateProductCommand(storeId, categoryId, "Galletas", null, null, null);

        when(categoryRepository.findByIdAndStoreId(categoryId, storeId)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () ->
                createProductService.execute(command)
        );
        verify(productRepository, never()).save(any());
    }

    @Test
    @DisplayName("Should fail with ConflictException when slug already exists in store")
    void shouldThrowConflictExceptionWhenSlugExists() {
        var command = new CreateProductCommand(storeId, categoryId, "Cheesecake de Fresa", "cheesecake-de-fresa", "Desc", null);
        Category mockCategory = Category.create(storeId, "Tortas", "Desc");

        when(categoryRepository.findByIdAndStoreId(categoryId, storeId)).thenReturn(Optional.of(mockCategory));
        when(productRepository.existsByStoreIdAndSlug(storeId, "cheesecake-de-fresa")).thenReturn(true);

        assertThrows(ConflictException.class, () ->
                createProductService.execute(command)
        );
        verify(productRepository, never()).save(any());
    }

    @Test
    @DisplayName("Should persist multiple images in product_images on creation")
    void shouldPersistMultipleImagesOnCreation() {
        var command = new CreateProductCommand(
                storeId,
                categoryId,
                "Brownies",
                "brownies",
                "Desc",
                null,
                java.util.List.of("https://cdn.example.com/a.jpg", "https://cdn.example.com/b.jpg")
        );
        Category mockCategory = Category.create(storeId, "Postres", "Desc");

        when(categoryRepository.findByIdAndStoreId(categoryId, storeId)).thenReturn(Optional.of(mockCategory));
        when(productRepository.existsByStoreIdAndSlug(storeId, "brownies")).thenReturn(false);
        when(productRepository.save(any(Product.class))).thenAnswer(inv -> inv.getArgument(0));

        Product created = createProductService.execute(command);
        assertEquals("https://cdn.example.com/a.jpg", created.getImageUrl());
        verify(productRepository).replaceProductImages(
                created.getId(),
                java.util.List.of("https://cdn.example.com/a.jpg", "https://cdn.example.com/b.jpg")
        );
    }
}
