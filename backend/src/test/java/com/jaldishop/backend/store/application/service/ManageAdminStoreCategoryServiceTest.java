package com.jaldishop.backend.store.application.service;

import com.jaldishop.backend.identity.application.service.AdminAuditService;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceConflictException;
import com.jaldishop.backend.shared.infrastructure.revalidation.MarketplaceRevalidationEvent;
import com.jaldishop.backend.store.domain.enums.StoreCategoryStatus;
import com.jaldishop.backend.store.domain.model.StoreCategory;
import com.jaldishop.backend.store.domain.repository.StoreCategoryRepository;
import com.jaldishop.backend.store.web.dto.AdminStoreCategoryResponse;
import com.jaldishop.backend.store.web.dto.UpsertStoreCategoryRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ManageAdminStoreCategoryServiceTest {

    @Mock
    private StoreCategoryRepository repository;

    @Mock
    private AdminAuditService auditService;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private ManageAdminStoreCategoryService service;

    private final UUID adminId = UUID.randomUUID();

    @Test
    @DisplayName("list incluye conteo agregado de tiendas asignadas")
    void shouldListWithAssignedStoresCount() {
        StoreCategory cat = StoreCategory.create("Panaderías", "panaderias", "Pan artesanal", 1);
        when(repository.findAllAdmin(null, null)).thenReturn(List.of(cat));
        when(repository.countAllAssignedStores()).thenReturn(Map.of(cat.getId(), 7L));

        List<AdminStoreCategoryResponse> result = service.list(null, null);

        assertThat(result).hasSize(1);
        assertThat(result.getFirst().assignedStoresCount()).isEqualTo(7L);
        assertThat(result.getFirst().displayOrder()).isEqualTo(1);
    }

    @Test
    @DisplayName("create rechaza nombre duplicado case-insensitive con 409")
    void shouldRejectDuplicateNameOnCreate() {
        UpsertStoreCategoryRequest req = new UpsertStoreCategoryRequest("Panaderías", "panaderias", "Desc", 0);
        when(repository.existsByNameIgnoreCase("Panaderías")).thenReturn(true);

        assertThatThrownBy(() -> service.create(req, adminId, "admin@test.com", "127.0.0.1"))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("nombre");

        verify(repository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    @DisplayName("create guarda, audita con IP e invalida stores-directory")
    void shouldCreateAuditAndRevalidate() {
        UpsertStoreCategoryRequest req = new UpsertStoreCategoryRequest("  <b>Cafeterías</b>  ", "cafeterias", "Café", 2);
        when(repository.existsByNameIgnoreCase("Cafeterías")).thenReturn(false);
        when(repository.existsBySlugIgnoreCase("cafeterias")).thenReturn(false);
        when(repository.save(any(StoreCategory.class))).thenAnswer(inv -> inv.getArgument(0));

        AdminStoreCategoryResponse created = service.create(req, adminId, "admin@test.com", "10.0.0.5");

        assertThat(created.name()).isEqualTo("Cafeterías");
        assertThat(created.displayOrder()).isEqualTo(2);
        verify(auditService).logSuccess(eq(adminId), eq("admin@test.com"), eq("CREATE_STORE_CATEGORY"),
                eq("STORE_CATEGORY"), eq(created.id()), eq("10.0.0.5"), any());

        ArgumentCaptor<MarketplaceRevalidationEvent> eventCaptor = ArgumentCaptor.forClass(MarketplaceRevalidationEvent.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        assertThat(eventCaptor.getValue().type()).isEqualTo(MarketplaceRevalidationEvent.RevalidationType.STORES_DIRECTORY_UPDATED);
    }

    @Test
    @DisplayName("delete bloquea con 409 y sugiere DEACTIVATE si tiene tiendas asignadas")
    void shouldBlockDeleteWhenAssignedToStores() {
        StoreCategory cat = StoreCategory.create("Cafeterías", "cafeterias", "Desc", 1);
        when(repository.findByIdForUpdate(cat.getId())).thenReturn(Optional.of(cat));
        when(repository.countAssignedStores(cat.getId())).thenReturn(3L);

        assertThatThrownBy(() -> service.delete(cat.getId(), adminId, "admin@test.com", "127.0.0.1"))
                .isInstanceOf(ResourceConflictException.class)
                .satisfies(ex -> {
                    ResourceConflictException rce = (ResourceConflictException) ex;
                    assertThat(rce.getCode()).isEqualTo("STORE_CATEGORY_IN_USE");
                    assertThat(rce.getMetadata()).containsEntry("suggestedAction", "DEACTIVATE");
                    assertThat(rce.getMetadata()).containsEntry("assignedStoresCount", 3L);
                });

        verify(repository, never()).deleteById(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    @DisplayName("updateStatus cambia estado, audita e invalida stores-directory")
    void shouldUpdateStatus() {
        StoreCategory cat = StoreCategory.create("Cafeterías", "cafeterias", "Desc", 1);
        when(repository.findByIdForUpdate(cat.getId())).thenReturn(Optional.of(cat));
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(repository.countAssignedStores(cat.getId())).thenReturn(1L);

        AdminStoreCategoryResponse updated = service.updateStatus(
                cat.getId(), StoreCategoryStatus.INACTIVE, adminId, "admin@test.com", "127.0.0.1"
        );

        assertThat(updated.status()).isEqualTo(StoreCategoryStatus.INACTIVE);
        verify(auditService).logSuccess(eq(adminId), eq("admin@test.com"), eq("DEACTIVATE_STORE_CATEGORY"),
                eq("STORE_CATEGORY"), eq(cat.getId()), eq("127.0.0.1"), any());
        verify(eventPublisher).publishEvent(any(MarketplaceRevalidationEvent.class));
    }
}
