package com.jaldishop.backend.store.web.controller;

import com.jaldishop.backend.shared.security.JwtPrincipal;
import com.jaldishop.backend.shared.exception.GlobalExceptionHandler;
import com.jaldishop.backend.shared.exception.ResourceConflictException;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import com.jaldishop.backend.shared.util.MethodValidationTestSupport;
import com.jaldishop.backend.store.application.service.ManageAdminStoreCategoryService;
import com.jaldishop.backend.store.domain.enums.StoreCategoryStatus;
import com.jaldishop.backend.store.web.dto.AdminStoreCategoryResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AdminStoreCategoryControllerTest {

    @Mock
    private ManageAdminStoreCategoryService service;

    @Mock
    private ClientIpResolver clientIpResolver;

    private MockMvc mockMvc;
    private final UUID adminId = UUID.randomUUID();
    private final JwtPrincipal adminPrincipal = new JwtPrincipal(adminId, Set.of("ADMIN"), 0L, false);

    @BeforeEach
    void setUp() {
        AdminStoreCategoryController controller = new AdminStoreCategoryController(service, clientIpResolver);
        HandlerMethodArgumentResolver authResolver = new HandlerMethodArgumentResolver() {
            @Override
            public boolean supportsParameter(MethodParameter parameter) {
                return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
            }

            @Override
            public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                                          NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
                return adminPrincipal;
            }
        };
        mockMvc = MockMvcBuilders.standaloneSetup(MethodValidationTestSupport.withParameterValidation(controller))
                .setCustomArgumentResolvers(authResolver)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/admin/store-categories - lista rubros")
    void shouldListStoreCategories() throws Exception {
        UUID catId = UUID.randomUUID();
        when(service.list("pan", StoreCategoryStatus.ACTIVE)).thenReturn(List.of(
                new AdminStoreCategoryResponse(catId, "Panaderías", "panaderias", "Desc", 1, StoreCategoryStatus.ACTIVE, 4L, Instant.now(), Instant.now())
        ));

        mockMvc.perform(get("/api/v1/admin/store-categories")
                        .param("query", "pan")
                        .param("status", "ACTIVE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Panaderías"))
                .andExpect(jsonPath("$[0].assignedStoresCount").value(4));
    }

    @Test
    @DisplayName("POST /api/v1/admin/store-categories - valida slug y retorna 201")
    void shouldCreateStoreCategory() throws Exception {
        UUID catId = UUID.randomUUID();
        when(clientIpResolver.resolveOrRemoteAddr(any())).thenReturn("127.0.0.1");
        when(service.create(any(), eq(adminId), eq(null), eq("127.0.0.1")))
                .thenReturn(new AdminStoreCategoryResponse(catId, "Postres", "postres", null, 3, StoreCategoryStatus.ACTIVE, 0L, Instant.now(), Instant.now()));

        mockMvc.perform(post("/api/v1/admin/store-categories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Postres","slug":"postres","displayOrder":3}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.slug").value("postres"))
                .andExpect(jsonPath("$.displayOrder").value(3));
    }

    @Test
    @DisplayName("POST /api/v1/admin/store-categories - rechaza slug inválido con 400")
    void shouldRejectInvalidSlug() throws Exception {
        mockMvc.perform(post("/api/v1/admin/store-categories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Postres","slug":"Postres Con Espacios!","displayOrder":0}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    @DisplayName("PATCH /api/v1/admin/store-categories/{id}/status - actualiza estado")
    void shouldUpdateStatus() throws Exception {
        UUID catId = UUID.randomUUID();
        when(clientIpResolver.resolveOrRemoteAddr(any())).thenReturn("127.0.0.1");
        when(service.updateStatus(eq(catId), eq(StoreCategoryStatus.INACTIVE), eq(adminId), eq(null), eq("127.0.0.1")))
                .thenReturn(new AdminStoreCategoryResponse(catId, "Postres", "postres", null, 0, StoreCategoryStatus.INACTIVE, 2L, Instant.now(), Instant.now()));

        mockMvc.perform(patch("/api/v1/admin/store-categories/" + catId + "/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"INACTIVE"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("INACTIVE"));
    }

    @Test
    @DisplayName("DELETE /api/v1/admin/store-categories/{id} - retorna 409 con metadata si está en uso")
    void shouldReturn409WhenInUse() throws Exception {
        UUID catId = UUID.randomUUID();
        when(clientIpResolver.resolveOrRemoteAddr(any())).thenReturn("127.0.0.1");
        doThrow(new ResourceConflictException(
                "STORE_CATEGORY_IN_USE",
                "En uso",
                Map.of("suggestedAction", "DEACTIVATE", "assignedStoresCount", 2L)
        )).when(service).delete(eq(catId), eq(adminId), eq(null), eq("127.0.0.1"));

        mockMvc.perform(delete("/api/v1/admin/store-categories/" + catId))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STORE_CATEGORY_IN_USE"))
                .andExpect(jsonPath("$.metadata.suggestedAction").value("DEACTIVATE"));
    }
}
