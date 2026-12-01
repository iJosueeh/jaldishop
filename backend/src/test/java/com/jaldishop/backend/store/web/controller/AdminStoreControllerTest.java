package com.jaldishop.backend.store.web.controller;

import com.jaldishop.backend.shared.security.JwtPrincipal;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.GlobalExceptionHandler;
import com.jaldishop.backend.shared.util.MethodValidationTestSupport;
import com.jaldishop.backend.store.application.command.ChangeStoreStatusCommand;
import com.jaldishop.backend.store.application.service.ChangeStoreStatusService;
import com.jaldishop.backend.store.application.query.GetAdminStoresQuery;
import com.jaldishop.backend.store.application.service.GetAdminStoresService;
import com.jaldishop.backend.store.domain.model.Store;
import com.jaldishop.backend.store.domain.enums.StoreStatus;
import com.jaldishop.backend.store.web.dto.AdminStoreDetailResponse;
import com.jaldishop.backend.store.web.dto.AdminStoreSummaryResponse;
import com.jaldishop.backend.store.web.mapper.AdminStoreResponseMapper;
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

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AdminStoreControllerTest {

    @Mock
    private GetAdminStoresService getAdminStoresService;

    @Mock
    private ChangeStoreStatusService changeStoreStatusService;

    @Mock
    private com.jaldishop.backend.store.application.service.AdminCreateStoreService adminCreateStoreService;

    @Mock
    private AdminStoreResponseMapper responseMapper;

    private MockMvc mockMvc;
    private UUID storeId;
    private UUID merchantId;
    private JwtPrincipal adminPrincipal;
    private Store testStore;

    @BeforeEach
    void setUp() {
        storeId = UUID.randomUUID();
        merchantId = UUID.randomUUID();
        adminPrincipal = new JwtPrincipal(UUID.randomUUID(), Set.of("ADMIN"));

        testStore = Store.create(
                merchantId,
                "Tienda Demo",
                "tienda-demo",
                "Descripcion",
                "987654321",
                "Direccion 123",
                "Ref",
                null,
                null,
                true,
                true,
                BigDecimal.valueOf(5),
                "PEN",
                null
        );

        AdminStoreController controller = new AdminStoreController(
                getAdminStoresService,
                changeStoreStatusService,
                adminCreateStoreService,
                responseMapper
        );

        HandlerMethodArgumentResolver authPrincipalResolver = new HandlerMethodArgumentResolver() {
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
                .setCustomArgumentResolvers(authPrincipalResolver)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/admin/stores - Debe listar tiendas")
    void shouldListStores() throws Exception {
        AdminStoreSummaryResponse summary = new AdminStoreSummaryResponse(
                storeId,
                merchantId,
                "Tienda Demo",
                "tienda-demo",
                "987654321",
                StoreStatus.ACTIVE,
                true,
                true,
                Instant.now(),
                Instant.now(),
                null
        );

        when(getAdminStoresService.execute(any(GetAdminStoresQuery.class))).thenReturn(List.of(testStore));
        when(responseMapper.toSummary(testStore)).thenReturn(summary);

        mockMvc.perform(get("/api/v1/admin/stores")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Tienda Demo"))
                .andExpect(jsonPath("$[0].slug").value("tienda-demo"));

        mockMvc.perform(get("/api/v1/admin/stores")
                        .param("query", "Tienda")
                        .param("limit", "20")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk());
        org.mockito.Mockito.verify(getAdminStoresService).execute(new GetAdminStoresQuery("Tienda", null, 20));
    }

    @Test
    @DisplayName("GET /api/v1/admin/stores/{id} - Debe obtener detalle de tienda")
    void shouldGetStoreById() throws Exception {
        AdminStoreDetailResponse detail = new AdminStoreDetailResponse(
                storeId,
                merchantId,
                "Tienda Demo",
                "tienda-demo",
                "Descripcion",
                "987654321",
                "Direccion 123",
                "Ref",
                null,
                null,
                true,
                true,
                BigDecimal.valueOf(5),
                "PEN",
                null,
                StoreStatus.ACTIVE,
                Instant.now(),
                Instant.now(),
                null
        );

        when(getAdminStoresService.execute(storeId)).thenReturn(testStore);
        when(responseMapper.toDetail(testStore)).thenReturn(detail);

        mockMvc.perform(get("/api/v1/admin/stores/{id}", storeId)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Tienda Demo"))
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    @DisplayName("PATCH /api/v1/admin/stores/{id}/suspend - Debe suspender tienda")
    void shouldSuspendStore() throws Exception {
        AdminStoreDetailResponse suspended = new AdminStoreDetailResponse(
                storeId,
                merchantId,
                "Tienda Demo",
                "tienda-demo",
                "Descripcion",
                "987654321",
                "Direccion 123",
                "Ref",
                null,
                null,
                true,
                true,
                BigDecimal.valueOf(5),
                "PEN",
                null,
                StoreStatus.SUSPENDED,
                Instant.now(),
                Instant.now(),
                null
        );

        when(changeStoreStatusService.execute(any(ChangeStoreStatusCommand.class))).thenReturn(testStore);
        when(responseMapper.toDetail(testStore)).thenReturn(suspended);

        mockMvc.perform(patch("/api/v1/admin/stores/{id}/suspend", storeId)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUSPENDED"));
    }

    @Test
    @DisplayName("PATCH /api/v1/admin/stores/{id}/activate - Debe reactivar tienda")
    void shouldActivateStore() throws Exception {
        AdminStoreDetailResponse activated = new AdminStoreDetailResponse(
                storeId,
                merchantId,
                "Tienda Demo",
                "tienda-demo",
                "Descripcion",
                "987654321",
                "Direccion 123",
                "Ref",
                null,
                null,
                true,
                true,
                BigDecimal.valueOf(5),
                "PEN",
                null,
                StoreStatus.ACTIVE,
                Instant.now(),
                Instant.now(),
                null
        );

        when(changeStoreStatusService.execute(any(ChangeStoreStatusCommand.class))).thenReturn(testStore);
        when(responseMapper.toDetail(testStore)).thenReturn(activated);

        mockMvc.perform(patch("/api/v1/admin/stores/{id}/activate", storeId)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    @DisplayName("GET /api/v1/admin/stores - 400 VALIDATION_ERROR con query demasiado largo y recuperación posterior")
    void listStoresInvalidQueryParameter() throws Exception {
        mockMvc.perform(get("/api/v1/admin/stores").param("query", "x".repeat(101)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        verifyNoInteractions(getAdminStoresService);

        when(getAdminStoresService.execute(any(GetAdminStoresQuery.class))).thenReturn(List.of());
        mockMvc.perform(get("/api/v1/admin/stores").param("query", "demo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());
    }

    @Test
    @DisplayName("PATCH /api/v1/admin/stores/{id}/suspend - Retorna 409 Conflict cuando la tienda ya está suspendida")
    void shouldReturn409WhenStoreAlreadySuspended() throws Exception {
        when(changeStoreStatusService.execute(any(ChangeStoreStatusCommand.class)))
                .thenThrow(new ConflictException("STORE_ALREADY_SUSPENDED", "La tienda ya se encuentra suspendida."));

        mockMvc.perform(patch("/api/v1/admin/stores/{id}/suspend", storeId)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STORE_ALREADY_SUSPENDED"))
                .andExpect(jsonPath("$.message").value("La tienda ya se encuentra suspendida."))
                .andExpect(jsonPath("$.errors").doesNotExist());
    }

    @Test
    @DisplayName("PATCH /api/v1/admin/stores/{id}/activate - Retorna 409 Conflict cuando la tienda ya está activa")
    void shouldReturn409WhenStoreAlreadyActive() throws Exception {
        when(changeStoreStatusService.execute(any(ChangeStoreStatusCommand.class)))
                .thenThrow(new ConflictException("STORE_ALREADY_ACTIVE", "La tienda ya se encuentra activa."));

        mockMvc.perform(patch("/api/v1/admin/stores/{id}/activate", storeId)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STORE_ALREADY_ACTIVE"))
                .andExpect(jsonPath("$.message").value("La tienda ya se encuentra activa."))
                .andExpect(jsonPath("$.errors").doesNotExist());
    }

    @Test
    @DisplayName("POST /api/v1/admin/stores - Debe delegar creación a AdminCreateStoreService")
    void shouldCreateStoreSuccessfully() throws Exception {
        AdminStoreDetailResponse detail = new AdminStoreDetailResponse(
                storeId,
                merchantId,
                "Tienda Nueva",
                "tienda-nueva",
                "Desc",
                "987654321",
                "Calle 123",
                "Piso 2",
                null,
                null,
                true,
                true,
                BigDecimal.valueOf(5),
                "PEN",
                null,
                StoreStatus.ACTIVE,
                Instant.now(),
                Instant.now(),
                null
        );

        when(adminCreateStoreService.execute(any(com.jaldishop.backend.store.application.command.CreateStoreCommand.class), any()))
                .thenReturn(testStore);
        when(responseMapper.toDetail(testStore)).thenReturn(detail);

        String json = """
                {
                    "merchantUserId": "%s",
                    "name": "Tienda Nueva",
                    "slug": "tienda-nueva",
                    "description": "Desc",
                    "contactPhone": "987654321",
                    "address": "Calle 123",
                    "pickupEnabled": true,
                    "deliveryEnabled": true,
                    "deliveryFeeAmount": 5.0,
                    "deliveryFeeCurrency": "PEN"
                }
                """.formatted(merchantId);

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/admin/stores")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Tienda Nueva"));

        verify(adminCreateStoreService).execute(any(com.jaldishop.backend.store.application.command.CreateStoreCommand.class), any());
    }
}
