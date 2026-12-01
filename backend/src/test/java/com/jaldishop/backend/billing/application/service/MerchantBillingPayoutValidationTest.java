package com.jaldishop.backend.billing.application.service;

import com.jaldishop.backend.billing.web.dto.MerchantPayoutDestinationResponse;
import com.jaldishop.backend.billing.web.dto.UpdatePayoutDestinationRequest;
import com.jaldishop.backend.shared.exception.BusinessRuleException;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.security.crypto.CryptoService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MerchantBillingPayoutValidationTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    @Mock
    private CryptoService cryptoService;

    private MerchantBillingQueryService service;
    private final UUID storeId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new MerchantBillingQueryService(jdbcTemplate, cryptoService);
    }

    @Test
    @DisplayName("Rechaza BANK_TRANSFER_CCI sin accountCci con 422")
    void shouldRequireCciForBankTransfer() {
        UpdatePayoutDestinationRequest req = new UpdatePayoutDestinationRequest(
                "BANK_TRANSFER_CCI", "BCP", "191-123", "", null,
                "Juan Perez", "DNI", "12345678"
        );

        assertThatThrownBy(() -> service.saveOrUpdateDestination(storeId, req))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("CCI");
    }

    @Test
    @DisplayName("Rechaza YAPE_PHONE sin phoneNumber con 422")
    void shouldRequirePhoneForYape() {
        UpdatePayoutDestinationRequest req = new UpdatePayoutDestinationRequest(
                "YAPE_PHONE", null, null, null, "",
                "Juan Perez", "DNI", "12345678"
        );

        assertThatThrownBy(() -> service.saveOrUpdateDestination(storeId, req))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("celular");
    }

    @Test
    @DisplayName("Rechaza CCI duplicado en otra tienda con 409")
    void shouldRejectDuplicateCciBlindIndex() {
        UpdatePayoutDestinationRequest req = new UpdatePayoutDestinationRequest(
                "BANK_TRANSFER_CCI", "BCP", "191-123", "00219100000000000001", null,
                "Juan Perez", "DNI", "12345678"
        );
        when(jdbcTemplate.query(anyString(), any(RowMapper.class), eq(storeId))).thenReturn(List.of());
        when(cryptoService.encrypt(anyString())).thenReturn("enc");
        when(cryptoService.blindIndex("00219100000000000001")).thenReturn("blind-123");
        when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class), eq("blind-123"), eq(storeId)))
                .thenReturn(1);

        assertThatThrownBy(() -> service.saveOrUpdateDestination(storeId, req))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("CCI");
    }

    @Test
    @DisplayName("Resetea isVerified=false cuando cambia cuenta bancaria")
    void shouldResetIsVerifiedWhenSensitiveFieldsChange() {
        UUID destId = UUID.randomUUID();
        MerchantPayoutDestinationResponse existing = new MerchantPayoutDestinationResponse(
                destId, storeId, "BANK_TRANSFER_CCI", "BCP", "191-111", "00219100000000000001",
                null, "Juan Perez", "DNI", "12345678", true, true, Instant.now()
        );
        UpdatePayoutDestinationRequest req = new UpdatePayoutDestinationRequest(
                "BANK_TRANSFER_CCI", "BCP", "191-222", "00219100000000000002", null,
                "Juan Perez", "DNI", "12345678"
        );
        when(jdbcTemplate.query(anyString(), any(RowMapper.class), eq(storeId))).thenReturn(List.of(existing));
        when(cryptoService.encrypt(anyString())).thenReturn("enc");
        when(cryptoService.blindIndex("00219100000000000002")).thenReturn("blind-456");
        when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class), eq("blind-456"), eq(storeId)))
                .thenReturn(0);

        MerchantPayoutDestinationResponse updated = service.saveOrUpdateDestination(storeId, req);

        assertThat(updated.isVerified()).isFalse();
    }
}
