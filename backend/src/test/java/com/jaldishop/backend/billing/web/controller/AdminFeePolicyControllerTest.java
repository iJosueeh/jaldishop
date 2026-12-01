package com.jaldishop.backend.billing.web.controller;

import com.jaldishop.backend.billing.application.service.ManageFeePolicyService;
import com.jaldishop.backend.billing.web.dto.AdminFeePolicyResponse;
import com.jaldishop.backend.shared.exception.GlobalExceptionHandler;
import com.jaldishop.backend.shared.security.JwtPrincipal;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import com.jaldishop.backend.shared.util.MethodValidationTestSupport;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AdminFeePolicyControllerTest {

    @Mock
    private ManageFeePolicyService service;

    @Mock
    private ClientIpResolver clientIpResolver;

    private MockMvc mockMvc;
    private final UUID adminId = UUID.randomUUID();
    private final JwtPrincipal primaryAdmin = new JwtPrincipal(adminId, Set.of("ADMIN"), 0L, true);

    @BeforeEach
    void setUp() {
        AdminFeePolicyController controller = new AdminFeePolicyController(service, clientIpResolver);
        HandlerMethodArgumentResolver authResolver = new HandlerMethodArgumentResolver() {
            @Override
            public boolean supportsParameter(MethodParameter parameter) {
                return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
            }

            @Override
            public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                                          NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
                return primaryAdmin;
            }
        };
        mockMvc = MockMvcBuilders.standaloneSetup(MethodValidationTestSupport.withParameterValidation(controller))
                .setCustomArgumentResolvers(authResolver)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/admin/fee-policies - lista políticas")
    void shouldListPolicies() throws Exception {
        when(service.list(null, true, "GLOBAL")).thenReturn(List.of(
                new AdminFeePolicyResponse("DEFAULT_PERU_COMMERCE", "Estándar", null, null,
                        new BigDecimal("0.0350"), new BigDecimal("0.0200"), new BigDecimal("0.90"),
                        new BigDecimal("60.00"), new BigDecimal("0.1800"), true, null, null, Instant.now(), Instant.now())
        ));

        mockMvc.perform(get("/api/v1/admin/fee-policies")
                        .param("isActive", "true")
                        .param("scope", "GLOBAL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("DEFAULT_PERU_COMMERCE"));
    }

    @Test
    @DisplayName("POST /api/v1/admin/fee-policies - rechaza tasa > 1.0000 con 400")
    void shouldRejectRateOverOne() throws Exception {
        mockMvc.perform(post("/api/v1/admin/fee-policies")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "id": "INVALID_RATE",
                                  "name": "Tasa inválida",
                                  "merchantTakeRatePct": 1.25,
                                  "merchantCashTakeRatePct": 0.02,
                                  "customerServiceFeeFixed": 0.90,
                                  "customerServiceFeeThresholdWaive": 60.00,
                                  "igvRate": 0.18
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    @DisplayName("POST /api/v1/admin/fee-policies - crea política válida con 201")
    void shouldCreatePolicy() throws Exception {
        when(clientIpResolver.resolveOrRemoteAddr(any())).thenReturn("127.0.0.1");
        when(service.create(any(), eq(adminId), eq("127.0.0.1"))).thenReturn(
                new AdminFeePolicyResponse("PROMO_2026", "Promo 2026", null, null,
                        new BigDecimal("0.0250"), new BigDecimal("0.0150"), new BigDecimal("0.90"),
                        new BigDecimal("60.00"), new BigDecimal("0.1800"), true, null, null, Instant.now(), Instant.now())
        );

        mockMvc.perform(post("/api/v1/admin/fee-policies")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "id": "PROMO_2026",
                                  "name": "Promo 2026",
                                  "merchantTakeRatePct": 0.0250,
                                  "merchantCashTakeRatePct": 0.0150,
                                  "customerServiceFeeFixed": 0.90,
                                  "customerServiceFeeThresholdWaive": 60.00,
                                  "igvRate": 0.1800
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("PROMO_2026"));
    }
}
