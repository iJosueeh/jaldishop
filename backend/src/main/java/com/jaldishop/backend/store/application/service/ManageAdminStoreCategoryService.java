package com.jaldishop.backend.store.application.service;

import com.jaldishop.backend.identity.application.service.AdminAuditService;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceConflictException;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import com.jaldishop.backend.shared.infrastructure.revalidation.MarketplaceRevalidationEvent;
import com.jaldishop.backend.shared.security.TextSanitizer;
import com.jaldishop.backend.store.domain.enums.StoreCategoryStatus;
import com.jaldishop.backend.store.domain.model.StoreCategory;
import com.jaldishop.backend.store.domain.repository.StoreCategoryRepository;
import com.jaldishop.backend.store.web.dto.AdminStoreCategoryResponse;
import com.jaldishop.backend.store.web.dto.UpsertStoreCategoryRequest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class ManageAdminStoreCategoryService {

    private static final String TARGET_TYPE = "STORE_CATEGORY";

    private final StoreCategoryRepository repository;
    private final AdminAuditService auditService;
    private final ApplicationEventPublisher eventPublisher;

    public ManageAdminStoreCategoryService(
            StoreCategoryRepository repository,
            AdminAuditService auditService,
            ApplicationEventPublisher eventPublisher
    ) {
        this.repository = repository;
        this.auditService = auditService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public List<AdminStoreCategoryResponse> list(String query, StoreCategoryStatus status) {
        List<StoreCategory> categories = repository.findAllAdmin(query, status);
        Map<UUID, Long> counts = repository.countAllAssignedStores();
        return categories.stream()
                .map(c -> AdminStoreCategoryResponse.fromDomain(c, counts.getOrDefault(c.getId(), 0L)))
                .toList();
    }

    @Transactional(readOnly = true)
    public AdminStoreCategoryResponse getById(UUID id) {
        StoreCategory category = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("STORE_CATEGORY_NOT_FOUND", "Rubro de tienda no encontrado."));
        long assignedCount = repository.countAssignedStores(id);
        return AdminStoreCategoryResponse.fromDomain(category, assignedCount);
    }

    @Transactional
    public AdminStoreCategoryResponse create(
            UpsertStoreCategoryRequest request,
            UUID adminId,
            String adminEmail,
            String ipAddress
    ) {
        String name = TextSanitizer.sanitizePlainText(request.name());
        String slug = request.slug().trim().toLowerCase(Locale.ROOT);
        String description = TextSanitizer.sanitizePlainText(request.description());
        int displayOrder = request.displayOrder() != null ? request.displayOrder() : 0;

        if (repository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("STORE_CATEGORY_NAME_EXISTS", "Ya existe un rubro con ese nombre.");
        }
        if (repository.existsBySlugIgnoreCase(slug)) {
            throw new ConflictException("STORE_CATEGORY_SLUG_EXISTS", "Ya existe un rubro con ese slug.");
        }

        StoreCategory created = StoreCategory.create(name, slug, description, displayOrder);
        StoreCategory saved = repository.save(created);

        auditService.logSuccess(
                adminId,
                adminEmail,
                "CREATE_STORE_CATEGORY",
                TARGET_TYPE,
                saved.getId(),
                ipAddress,
                "Rubro creado: " + saved.getName() + " (" + saved.getSlug() + ")"
        );
        eventPublisher.publishEvent(MarketplaceRevalidationEvent.storesDirectoryUpdated());

        return AdminStoreCategoryResponse.fromDomain(saved, 0L);
    }

    @Transactional
    public AdminStoreCategoryResponse update(
            UUID id,
            UpsertStoreCategoryRequest request,
            UUID adminId,
            String adminEmail,
            String ipAddress
    ) {
        StoreCategory category = repository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("STORE_CATEGORY_NOT_FOUND", "Rubro de tienda no encontrado."));

        String name = TextSanitizer.sanitizePlainText(request.name());
        String slug = request.slug().trim().toLowerCase(Locale.ROOT);
        String description = TextSanitizer.sanitizePlainText(request.description());
        int displayOrder = request.displayOrder() != null ? request.displayOrder() : category.getDisplayOrder();

        if (repository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new ConflictException("STORE_CATEGORY_NAME_EXISTS", "Ya existe otro rubro con ese nombre.");
        }
        if (repository.existsBySlugIgnoreCaseAndIdNot(slug, id)) {
            throw new ConflictException("STORE_CATEGORY_SLUG_EXISTS", "Ya existe otro rubro con ese slug.");
        }

        category.update(name, slug, description, displayOrder);
        StoreCategory saved = repository.save(category);
        long assignedCount = repository.countAssignedStores(id);

        auditService.logSuccess(
                adminId,
                adminEmail,
                "UPDATE_STORE_CATEGORY",
                TARGET_TYPE,
                saved.getId(),
                ipAddress,
                "Rubro actualizado: " + saved.getName() + " (" + saved.getSlug() + "), orden=" + saved.getDisplayOrder()
        );
        eventPublisher.publishEvent(MarketplaceRevalidationEvent.storesDirectoryUpdated());

        return AdminStoreCategoryResponse.fromDomain(saved, assignedCount);
    }

    @Transactional
    public AdminStoreCategoryResponse updateStatus(
            UUID id,
            StoreCategoryStatus status,
            UUID adminId,
            String adminEmail,
            String ipAddress
    ) {
        StoreCategory category = repository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("STORE_CATEGORY_NOT_FOUND", "Rubro de tienda no encontrado."));

        if (status == StoreCategoryStatus.ACTIVE) {
            category.activate();
        } else {
            category.deactivate();
        }

        StoreCategory saved = repository.save(category);
        long assignedCount = repository.countAssignedStores(id);

        auditService.logSuccess(
                adminId,
                adminEmail,
                status == StoreCategoryStatus.ACTIVE ? "ACTIVATE_STORE_CATEGORY" : "DEACTIVATE_STORE_CATEGORY",
                TARGET_TYPE,
                saved.getId(),
                ipAddress,
                "Estado cambiado a " + status.name() + " para rubro " + saved.getName()
        );
        eventPublisher.publishEvent(MarketplaceRevalidationEvent.storesDirectoryUpdated());

        return AdminStoreCategoryResponse.fromDomain(saved, assignedCount);
    }

    @Transactional
    public void delete(
            UUID id,
            UUID adminId,
            String adminEmail,
            String ipAddress
    ) {
        StoreCategory category = repository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("STORE_CATEGORY_NOT_FOUND", "Rubro de tienda no encontrado."));

        long assignedCount = repository.countAssignedStores(id);
        if (assignedCount > 0) {
            throw new ResourceConflictException(
                    "STORE_CATEGORY_IN_USE",
                    "No puedes eliminar este rubro porque está asignado a " + assignedCount + " tienda(s). Desactívalo en su lugar.",
                    Map.of(
                            "suggestedAction", "DEACTIVATE",
                            "currentStatus", category.getStatus().name(),
                            "assignedStoresCount", assignedCount,
                            "blockingReason", "El rubro tiene tiendas asociadas en store_category_assignments."
                    )
            );
        }

        repository.deleteById(id);
        auditService.logSuccess(
                adminId,
                adminEmail,
                "DELETE_STORE_CATEGORY",
                TARGET_TYPE,
                id,
                ipAddress,
                "Rubro eliminado: " + category.getName() + " (" + category.getSlug() + ")"
        );
        eventPublisher.publishEvent(MarketplaceRevalidationEvent.storesDirectoryUpdated());
    }
}
