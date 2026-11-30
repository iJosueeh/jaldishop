package com.jaldishop.backend.catalog.web.controller;

import com.jaldishop.backend.catalog.application.command.CreateProductCommand;
import com.jaldishop.backend.catalog.application.service.CreateProductService;
import com.jaldishop.backend.catalog.application.query.GetProductsQuery;
import com.jaldishop.backend.catalog.application.service.GetProductsService;
import com.jaldishop.backend.catalog.application.command.UpdateProductCommand;
import com.jaldishop.backend.catalog.application.service.ManageProductLifecycleService;
import com.jaldishop.backend.catalog.application.service.UpdateProductService;
import com.jaldishop.backend.catalog.domain.model.Product;
import com.jaldishop.backend.catalog.domain.model.ProductVariant;
import com.jaldishop.backend.catalog.domain.repository.ProductVariantRepository;
import com.jaldishop.backend.catalog.web.dto.CreateProductRequest;
import com.jaldishop.backend.catalog.web.dto.ProductResponse;
import com.jaldishop.backend.catalog.web.dto.UpdateCatalogStatusRequest;
import com.jaldishop.backend.catalog.web.dto.UpdateProductRequest;
import com.jaldishop.backend.catalog.web.mapper.ProductResponseMapper;
import com.jaldishop.backend.shared.security.JwtPrincipal;
import com.jaldishop.backend.shared.web.dto.DeleteResourceResponse;
import com.jaldishop.backend.store.application.service.StoreContextService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/merchants/stores/{storeId}/products")
@PreAuthorize("hasRole('MERCHANT')")
public class MerchantProductController {

    private final CreateProductService createProductService;
    private final UpdateProductService updateProductService;
    private final GetProductsService getProductsService;
    private final StoreContextService storeContextService;
    private final ProductResponseMapper responseMapper;
    private final ProductVariantRepository variantRepository;
    private final ManageProductLifecycleService lifecycleService;

    public MerchantProductController(
            CreateProductService createProductService,
            UpdateProductService updateProductService,
            GetProductsService getProductsService,
            StoreContextService storeContextService,
            ProductResponseMapper responseMapper,
            ProductVariantRepository variantRepository
    ) {
        this(createProductService, updateProductService, getProductsService, storeContextService, responseMapper, variantRepository, null);
    }

    @Autowired
    public MerchantProductController(
            CreateProductService createProductService,
            UpdateProductService updateProductService,
            GetProductsService getProductsService,
            StoreContextService storeContextService,
            ProductResponseMapper responseMapper,
            ProductVariantRepository variantRepository,
            ManageProductLifecycleService lifecycleService
    ) {
        this.createProductService = createProductService;
        this.updateProductService = updateProductService;
        this.getProductsService = getProductsService;
        this.storeContextService = storeContextService;
        this.responseMapper = responseMapper;
        this.variantRepository = variantRepository;
        this.lifecycleService = lifecycleService;
    }

    @PostMapping
    public ResponseEntity<ProductResponse> createProduct(
            @AuthenticationPrincipal JwtPrincipal principal,
            @PathVariable UUID storeId,
            @Valid @RequestBody CreateProductRequest request
    ) {
        storeContextService.validateStoreOwnership(storeId, principal);
        var command = new CreateProductCommand(
                storeId,
                request.categoryId(),
                request.name(),
                request.slug(),
                request.description(),
                request.imageUrl(),
                request.images()
        );
        Product created = createProductService.execute(command);
        List<String> images = getProductsService.getOrderedImageUrls(created.getId());
        ProductResponse response = (images != null && !images.isEmpty())
                ? responseMapper.toResponse(created, null, Collections.emptyMap(), images)
                : responseMapper.toResponse(created);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    public ResponseEntity<List<ProductResponse>> getProducts(
            @AuthenticationPrincipal JwtPrincipal principal,
            @PathVariable UUID storeId,
            @RequestParam(required = false) UUID categoryId
    ) {
        storeContextService.validateStoreOwnership(storeId, principal);
        List<Product> products = getProductsService.execute(new GetProductsQuery(storeId, categoryId));
        List<UUID> productIds = products.stream().map(Product::getId).toList();
        Map<UUID, List<String>> imagesByProductId = getProductsService.getOrderedImageUrlsByProductIds(productIds);

        if (variantRepository == null) {
            List<ProductResponse> response = products.stream()
                    .map(product -> {
                        List<String> images = imagesByProductId.get(product.getId());
                        return (images != null && !images.isEmpty())
                                ? responseMapper.toResponse(product, null, Collections.emptyMap(), images)
                                : responseMapper.toResponse(product);
                    })
                    .toList();
            return ResponseEntity.ok(response);
        }

        List<ProductVariant> allVariants = variantRepository.findByStoreId(storeId);
        Map<UUID, List<ProductVariant>> variantsByProductId = allVariants.stream()
                .collect(Collectors.groupingBy(ProductVariant::getProductId));

        List<ProductResponse> response = products.stream()
                .map(product -> {
                    List<ProductVariant> vars = variantsByProductId.get(product.getId());
                    List<String> images = imagesByProductId.get(product.getId());
                    boolean hasVars = vars != null && !vars.isEmpty();
                    boolean hasImages = images != null && !images.isEmpty();
                    if (!hasVars && !hasImages) {
                        return responseMapper.toMerchantResponse(product);
                    }
                    if (!hasImages) {
                        return responseMapper.toMerchantResponse(product, vars);
                    }
                    return responseMapper.toMerchantResponse(
                            product,
                            hasVars ? vars : null,
                            Collections.emptyMap(),
                            images
                    );
                })
                .toList();
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{productId}")
    public ResponseEntity<ProductResponse> getProduct(
            @AuthenticationPrincipal JwtPrincipal principal,
            @PathVariable UUID storeId,
            @PathVariable UUID productId
    ) {
        storeContextService.validateStoreOwnership(storeId, principal);
        Product product = getProductsService.execute(productId, storeId);
        List<ProductVariant> variants = variantRepository != null
                ? variantRepository.findByProductId(productId)
                : null;
        List<String> images = getProductsService.getOrderedImageUrls(productId);
        boolean hasVars = variants != null && !variants.isEmpty();
        boolean hasImages = images != null && !images.isEmpty();
        if (!hasVars && !hasImages) {
            return ResponseEntity.ok(responseMapper.toMerchantResponse(product));
        }
        if (!hasImages) {
            return ResponseEntity.ok(responseMapper.toMerchantResponse(product, variants));
        }
        return ResponseEntity.ok(responseMapper.toMerchantResponse(
                product,
                hasVars ? variants : null,
                Collections.emptyMap(),
                images
        ));
    }

    @PutMapping("/{productId}")
    public ResponseEntity<ProductResponse> updateProduct(
            @AuthenticationPrincipal JwtPrincipal principal,
            @PathVariable UUID storeId,
            @PathVariable UUID productId,
            @Valid @RequestBody UpdateProductRequest request
    ) {
        storeContextService.validateStoreOwnership(storeId, principal);
        var command = new UpdateProductCommand(
                productId,
                storeId,
                request.categoryId(),
                request.name(),
                request.slug(),
                request.description(),
                request.imageUrl(),
                request.status(),
                request.images()
        );
        Product updated = updateProductService.execute(command);
        List<String> images = getProductsService.getOrderedImageUrls(updated.getId());
        ProductResponse response = (images != null && !images.isEmpty())
                ? responseMapper.toResponse(updated, null, Collections.emptyMap(), images)
                : responseMapper.toResponse(updated);
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{productId}/status")
    public ResponseEntity<ProductResponse> updateProductStatus(
            @AuthenticationPrincipal JwtPrincipal principal,
            @PathVariable UUID storeId,
            @PathVariable UUID productId,
            @Valid @RequestBody UpdateCatalogStatusRequest request
    ) {
        storeContextService.validateStoreOwnership(storeId, principal);
        Product updated = lifecycleService.updateStatus(productId, storeId, request.status());
        return ResponseEntity.ok(responseMapper.toResponse(updated));
    }

    @DeleteMapping("/{productId}")
    public ResponseEntity<DeleteResourceResponse> deleteProduct(
            @AuthenticationPrincipal JwtPrincipal principal,
            @PathVariable UUID storeId,
            @PathVariable UUID productId
    ) {
        storeContextService.validateStoreOwnership(storeId, principal);
        lifecycleService.delete(productId, storeId);
        return ResponseEntity.ok(DeleteResourceResponse.deleted(
                productId,
                "El producto fue eliminado permanentemente del catálogo."
        ));
    }
}