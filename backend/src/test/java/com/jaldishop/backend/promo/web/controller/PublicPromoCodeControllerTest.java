package com.jaldishop.backend.promo.web.controller;

import com.jaldishop.backend.promo.application.dto.PublicStorePromoResponse;
import com.jaldishop.backend.promo.application.service.GetActiveBannerPromoService;
import com.jaldishop.backend.promo.application.service.GetPublicStorePromosService;
import com.jaldishop.backend.promo.application.service.ValidatePromoCodeService;
import com.jaldishop.backend.promo.domain.enums.DiscountType;
import com.jaldishop.backend.shared.exception.GlobalExceptionHandler;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import com.jaldishop.backend.shared.security.ratelimit.RateLimits;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class PublicPromoCodeControllerTest {

    @Mock
    private GetActiveBannerPromoService bannerService;
    @Mock
    private GetPublicStorePromosService publicStorePromosService;
    @Mock
    private ValidatePromoCodeService validateService;
    @Mock
    private RateLimits rateLimits;
    @Mock
    private ClientIpResolver clientIpResolver;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        PublicPromoCodeController controller = new PublicPromoCodeController(
                bannerService,
                publicStorePromosService,
                validateService,
                rateLimits,
                clientIpResolver
        );
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void returnsPublicPromosForStoreSlug() throws Exception {
        when(clientIpResolver.resolveOrRemoteAddr(any())).thenReturn("127.0.0.1");
        when(publicStorePromosService.execute("cafe-lima")).thenReturn(List.of(
                new PublicStorePromoResponse(
                        "CAFE15",
                        DiscountType.PERCENTAGE,
                        new BigDecimal("15.00"),
                        new BigDecimal("25.00"),
                        new BigDecimal("12.00"),
                        Instant.parse("2026-12-31T23:59:59Z")
                )
        ));

        mockMvc.perform(get("/api/v1/public/stores/cafe-lima/promo-codes"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value("CAFE15"))
                .andExpect(jsonPath("$[0].discountType").value("PERCENTAGE"))
                .andExpect(jsonPath("$[0].discountValue").value(15.00))
                .andExpect(jsonPath("$[0].minOrderAmount").value(25.00));

        verify(rateLimits).check("public-store-promos", "127.0.0.1", 60, Duration.ofMinutes(1));
    }
}
