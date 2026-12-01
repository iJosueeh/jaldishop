package com.jaldishop.backend.claimsbook.web.controller;

import com.jaldishop.backend.claimsbook.application.dto.AdminClaimDetailResponse;
import com.jaldishop.backend.claimsbook.application.dto.AdminClaimPiiResponse;
import com.jaldishop.backend.claimsbook.application.dto.AdminClaimsSummaryMetricsResponse;
import com.jaldishop.backend.claimsbook.application.service.AdminClaimsBookService;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ConsumerDocumentType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;
import com.jaldishop.backend.claimsbook.web.dto.RespondClaimRequest;
import com.jaldishop.backend.identity.domain.repository.UserRepository;
import com.jaldishop.backend.shared.security.JwtPrincipal;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import com.jaldishop.backend.shared.security.ratelimit.RateLimits;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@SpringJUnitConfig(AdminClaimsBookControllerTest.Config.class)
class AdminClaimsBookControllerTest {

    @Configuration
    @EnableMethodSecurity
    static class Config {
        @Bean
        AdminClaimsBookService adminClaimsBookService() {
            return mock(AdminClaimsBookService.class);
        }

        @Bean
        UserRepository userRepository() {
            return mock(UserRepository.class);
        }

        @Bean
        ClientIpResolver clientIpResolver() {
            return mock(ClientIpResolver.class);
        }

        @Bean
        RateLimits rateLimits() {
            return mock(RateLimits.class);
        }

        @Bean
        Clock clock() {
            return Clock.fixed(Instant.parse("2026-11-02T15:00:00Z"), ZoneOffset.UTC);
        }

        @Bean
        AdminClaimsBookController adminClaimsBookController(
                AdminClaimsBookService service,
                UserRepository userRepository,
                ClientIpResolver clientIpResolver,
                RateLimits rateLimits,
                Clock clock
        ) {
            return new AdminClaimsBookController(service, userRepository, clientIpResolver, rateLimits, clock);
        }
    }

    @Autowired
    private AdminClaimsBookController controller;

    @Autowired
    private AdminClaimsBookService service;

    @Autowired
    private ClientIpResolver clientIpResolver;

    @Autowired
    private RateLimits rateLimits;

    @BeforeEach
    void resetMocks() {
        reset(service, clientIpResolver, rateLimits);
        when(clientIpResolver.resolveOrRemoteAddr(any())).thenReturn("10.0.0.1");
    }

    @Test
    void rejectsUnauthenticatedAccess() {
        assertThatThrownBy(() -> controller.summary())
                .isInstanceOf(AuthenticationCredentialsNotFoundException.class);
    }

    @Test
    @WithMockUser(roles = "MERCHANT")
    void rejectsMerchantRoleAccess() {
        assertThatThrownBy(() -> controller.summary())
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void allowsAdminRoleToReadSummaryAndRespond() {
        when(service.getSummaryMetrics()).thenReturn(new AdminClaimsSummaryMetricsResponse(3, 1, 2, 0, 5));
        UUID id = UUID.randomUUID();
        when(service.respond(any(), any(), any(), any(), any(), any())).thenReturn(
                new AdminClaimDetailResponse(
                        id, "JALDI-REC-2026-000001", "María Pérez", ConsumerDocumentType.DNI, "12345678",
                        "maria@test.com", "999888777", "Av. Lima 123", "Lima", "Lima", "Miraflores",
                        false, null, ContractedGoodType.PRODUCTO, BigDecimal.TEN, null, null, null, null,
                        "Torta", ClaimType.RECLAMO, "Detalle", "Pedido", ClaimStatus.RESPONDIDO,
                        Instant.now(), LocalDate.of(2026, 11, 23), 10,
                        "Respuesta oficial registrada.", UUID.randomUUID(), "admin@jaldishop.com",
                        Instant.now(), Instant.now()
                )
        );

        var summary = controller.summary();
        assertThat(summary.getBody()).isNotNull();
        assertThat(summary.getBody().pendingCount()).isEqualTo(3);

        var responded = controller.respond(
                id,
                new RespondClaimRequest("Respuesta oficial registrada.", ClaimStatus.RESPONDIDO),
                new JwtPrincipal(UUID.randomUUID(), Set.of("ADMIN")),
                null
        );
        assertThat(responded.getBody()).isNotNull();
        assertThat(responded.getBody().status()).isEqualTo(ClaimStatus.RESPONDIDO);
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void allowsAdminToRevealPiiWithRateLimitCheck() {
        UUID id = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        when(service.revealPii(eq(id), eq(adminId), any(), eq("10.0.0.1"))).thenReturn(
                new AdminClaimPiiResponse("María Pérez", "12345678", "maria@test.com", "999888777", "Av. Lima 123", null)
        );

        var response = controller.revealPii(id, new JwtPrincipal(adminId, Set.of("ADMIN")), null);

        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().documentNumber()).isEqualTo("12345678");
        verify(rateLimits).checkAuthenticated(eq("claims-book-pii-reveal"), eq(adminId), eq(20), any());
    }

    @Test
    @WithMockUser(roles = "MERCHANT")
    void rejectsMerchantFromRevealingPii() {
        assertThatThrownBy(() -> controller.revealPii(UUID.randomUUID(), null, null))
                .isInstanceOf(AccessDeniedException.class);
    }
}
