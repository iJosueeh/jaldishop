package com.jaldishop.backend.claimsbook.web.controller;

import com.jaldishop.backend.claimsbook.application.dto.ClaimSubmissionResponse;
import com.jaldishop.backend.claimsbook.application.dto.PublicClaimStatusResponse;
import com.jaldishop.backend.claimsbook.application.service.GetPublicClaimStatusService;
import com.jaldishop.backend.claimsbook.application.service.SubmitClaimService;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;
import com.jaldishop.backend.shared.exception.GlobalExceptionHandler;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import com.jaldishop.backend.shared.security.ratelimit.LoginRateLimitAdvice;
import com.jaldishop.backend.shared.security.ratelimit.RateLimitExceeded;
import com.jaldishop.backend.shared.security.ratelimit.RateLimits;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.time.LocalDate;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class PublicClaimsBookControllerTest {

    @Mock
    private SubmitClaimService submitService;
    @Mock
    private GetPublicClaimStatusService statusService;
    @Mock
    private RateLimits rateLimits;
    @Mock
    private ClientIpResolver clientIpResolver;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        PublicClaimsBookController controller = new PublicClaimsBookController(
                submitService, statusService, rateLimits, clientIpResolver
        );
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new LoginRateLimitAdvice(rateLimits), new GlobalExceptionHandler())
                .build();
        when(clientIpResolver.resolveOrRemoteAddr(any())).thenReturn("127.0.0.1");
    }

    @Test
    void submitsValidClaimAndReturns201WithOfficialCode() throws Exception {
        when(submitService.execute(any())).thenReturn(new ClaimSubmissionResponse(
                "JALDI-REC-2026-000001",
                ClaimStatus.PENDIENTE,
                Instant.parse("2026-11-02T15:00:00Z"),
                LocalDate.of(2026, 11, 23),
                false
        ));

        String payload = """
                {
                  "fullName": "Carlos Mendoza",
                  "documentType": "DNI",
                  "documentNumber": "12345678",
                  "email": "carlos@example.com",
                  "phone": "987654321",
                  "address": "Av. Arequipa 1234",
                  "department": "Lima",
                  "province": "Lima",
                  "district": "Lince",
                  "isMinor": false,
                  "goodType": "PRODUCTO",
                  "claimedAmount": 55.00,
                  "goodDescription": "Caja de alfajores artesanales",
                  "claimType": "RECLAMO",
                  "claimDetail": "El pedido llegó incompleto y con dos unidades rotas.",
                  "consumerRequest": "Solicito reposición del producto en buen estado.",
                  "acceptTerms": true
                }
                """;

        mockMvc.perform(post("/api/v1/public/claims-book")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.claimCode").value("JALDI-REC-2026-000001"))
                .andExpect(jsonPath("$.status").value("PENDIENTE"))
                .andExpect(jsonPath("$.maxResponseDate").value("2026-11-23"));
    }

    @Test
    void returns429WhenRateLimitIsExceeded() throws Exception {
        doThrow(new RateLimitExceeded(120)).when(rateLimits).check(anyString(), anyString(), anyInt(), any());

        String payload = """
                {
                  "fullName": "Carlos Mendoza",
                  "documentType": "DNI",
                  "documentNumber": "12345678",
                  "email": "carlos@example.com",
                  "phone": "987654321",
                  "address": "Av. Arequipa 1234",
                  "department": "Lima",
                  "province": "Lima",
                  "district": "Lince",
                  "isMinor": false,
                  "goodType": "PRODUCTO",
                  "claimedAmount": 55.00,
                  "goodDescription": "Caja de alfajores artesanales",
                  "claimType": "RECLAMO",
                  "claimDetail": "El pedido llegó incompleto y con dos unidades rotas.",
                  "consumerRequest": "Solicito reposición del producto en buen estado.",
                  "acceptTerms": true
                }
                """;

        mockMvc.perform(post("/api/v1/public/claims-book")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void lookupReturnsStatusWithoutSensitivePiiAndUniform404OnMismatch() throws Exception {
        when(statusService.execute("JALDI-REC-2026-000001", "12345678")).thenReturn(
                new PublicClaimStatusResponse(
                        "JALDI-REC-2026-000001",
                        ClaimStatus.RESPONDIDO,
                        ClaimType.RECLAMO,
                        ContractedGoodType.PRODUCTO,
                        Instant.parse("2026-11-02T15:00:00Z"),
                        LocalDate.of(2026, 11, 23),
                        10,
                        Instant.parse("2026-11-05T14:00:00Z"),
                        "Se procedió con el reembolso total."
                )
        );
        when(statusService.execute("JALDI-REC-2026-000001", "00000000"))
                .thenThrow(new ResourceNotFoundException("CLAIMS_BOOK_NOT_FOUND", "No encontrado"));

        mockMvc.perform(get("/api/v1/public/claims-book/JALDI-REC-2026-000001")
                        .param("documentNumber", "12345678"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.claimCode").value("JALDI-REC-2026-000001"))
                .andExpect(jsonPath("$.status").value("RESPONDIDO"))
                .andExpect(jsonPath("$.email").doesNotExist())
                .andExpect(jsonPath("$.phone").doesNotExist());

        mockMvc.perform(get("/api/v1/public/claims-book/JALDI-REC-2026-000001")
                        .param("documentNumber", "00000000"))
                .andExpect(status().isNotFound());
    }
}
