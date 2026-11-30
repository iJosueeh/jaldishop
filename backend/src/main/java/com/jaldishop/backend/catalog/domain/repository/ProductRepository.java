package com.jaldishop.backend.catalog.domain.repository;

import com.jaldishop.backend.catalog.domain.model.*;
import com.jaldishop.backend.catalog.domain.enums.*;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface ProductRepository {
    Product save(Product product);
    Optional<Product> findById(UUID id);
    Optional<Product> findByIdAndStoreId(UUID id, UUID storeId);
    Optional<Product> findByStoreIdAndSlug(UUID storeId, String slug);
    List<Product> findByStoreId(UUID storeId);
    List<Product> findByStoreIdAndCategoryId(UUID storeId, UUID categoryId);
    boolean existsByStoreIdAndSlug(UUID storeId, String slug);
    boolean existsByStoreIdAndSlugAndIdNot(UUID storeId, String slug, UUID id);
    Optional<Product> lockByIdAndStoreIdForUpdate(UUID id, UUID storeId);
    boolean hasOperationalHistory(UUID productId);
    List<String> findProductImageUrls(UUID productId);
    default List<String> findOrderedImageUrls(UUID productId) {
        return List.of();
    }
    default Map<UUID, List<String>> findOrderedImageUrlsByProductIds(List<UUID> productIds) {
        return Map.of();
    }
    default void replaceProductImages(UUID productId, List<String> orderedImageUrls) {
    }
    void deleteProductAndSafeOrphans(UUID productId, UUID storeId);
}
