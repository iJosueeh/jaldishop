package com.jaldishop.backend.claimsbook.application.service;

import com.jaldishop.backend.claimsbook.application.dto.ClaimSubmissionResponse;
import com.jaldishop.backend.claimsbook.application.dto.SubmitClaimCommand;
import com.jaldishop.backend.claimsbook.application.port.ClaimsBookMail;
import com.jaldishop.backend.claimsbook.application.port.OrderReferenceLookup;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ConsumerDocumentType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;
import com.jaldishop.backend.claimsbook.domain.model.ClaimRecord;
import com.jaldishop.backend.claimsbook.domain.repository.ClaimsBookRepository;
import com.jaldishop.backend.claimsbook.domain.service.BusinessDaysCalculator;
import com.jaldishop.backend.shared.exception.BusinessRuleException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.task.SyncTaskExecutor;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SubmitClaimServiceTest {

    @Mock
    private ClaimsBookRepository repository;
    @Mock
    private OrderReferenceLookup orderLookup;
    @Mock
    private ClaimsBookMail mail;
    @Mock
    private TransactionTemplate transactionTemplate;

    private SubmitClaimService service;
    private Clock fixedClock;

    @BeforeEach
    void setUp() {
        fixedClock = Clock.fixed(Instant.parse("2026-11-02T15:00:00Z"), ZoneOffset.UTC);
        BusinessDaysCalculator calculator = new BusinessDaysCalculator(Set.of());
        service = new SubmitClaimService(
                repository,
                orderLookup,
                calculator,
                mail,
                new SyncTaskExecutor(),
                transactionTemplate,
                fixedClock
        );
    }

    @Test
    void generatesSequentialClaimCodeSanitizesHtmlAndDispatchesEmails() {
        when(transactionTemplate.execute(any())).thenAnswer(inv -> {
            TransactionCallback<?> cb = inv.getArgument(0);
            return cb.doInTransaction(mock(TransactionStatus.class));
        });
        when(orderLookup.findByOrderNumber("ORD-100")).thenReturn(
                Optional.of(new OrderReferenceLookup.OrderRef(UUID.randomUUID(), UUID.randomUUID(), "Panadería Lima"))
        );
        when(repository.nextCorrelativeForYear(2026)).thenReturn(42L);
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        SubmitClaimCommand cmd = new SubmitClaimCommand(
                UUID.randomUUID(),
                "  <b>María</b> Pérez ",
                ConsumerDocumentType.DNI,
                "12345678",
                "Maria@Example.com",
                "987 654 321",
                "Av. Javier Prado 123",
                "Lima",
                "Lima",
                "Miraflores",
                false,
                null,
                ContractedGoodType.PRODUCTO,
                new BigDecimal("49.90"),
                "ORD-100",
                null,
                "Torta artesanal de chocolate",
                ClaimType.RECLAMO,
                "El producto llegó <script>alert(1)</script> con el empaque dañado.",
                "Solicito reposición o reembolso completo.",
                true
        );

        ClaimSubmissionResponse response = service.execute(cmd);

        assertThat(response.claimCode()).isEqualTo("JALDI-REC-2026-000042");
        assertThat(response.status()).isEqualTo(ClaimStatus.PENDIENTE);
        assertThat(response.maxResponseDate()).isEqualTo(LocalDate.of(2026, 11, 23));
        assertThat(response.idempotentReplay()).isFalse();

        ArgumentCaptor<ClaimRecord> captor = ArgumentCaptor.forClass(ClaimRecord.class);
        verify(repository).save(captor.capture());
        ClaimRecord saved = captor.getValue();
        assertThat(saved.getFullName()).isEqualTo("María Pérez");
        assertThat(saved.getClaimDetail()).isEqualTo("El producto llegó alert(1) con el empaque dañado.");
        assertThat(saved.getEmail()).isEqualTo("maria@example.com");
        assertThat(saved.getStoreName()).isEqualTo("Panadería Lima");

        verify(mail).sendConsumerConfirmation(saved);
        verify(mail).sendInternalNotification(saved);
    }

    @Test
    void returnsIdempotentReplayWithoutCreatingDuplicateSequence() {
        UUID reqId = UUID.randomUUID();
        ClaimRecord existing = new ClaimRecord(
                UUID.randomUUID(), "JALDI-REC-2026-000007", reqId,
                "Juan", ConsumerDocumentType.DNI, "87654321", "juan@test.com", "999888777",
                "Calle 1", "Lima", "Lima", "Surco", false, null,
                ContractedGoodType.SERVICIO, BigDecimal.ZERO, null, null, null, null,
                "Servicio delivery", ClaimType.QUEJA, "Demora en atención al cliente.", "Mejorar tiempos.",
                true, ClaimStatus.PENDIENTE, Instant.parse("2026-11-01T10:00:00Z"),
                LocalDate.of(2026, 11, 20), null, null, null, null, Instant.parse("2026-11-01T10:00:00Z")
        );
        when(repository.findByClientRequestId(reqId)).thenReturn(Optional.of(existing));

        SubmitClaimCommand cmd = new SubmitClaimCommand(
                reqId, "Juan", ConsumerDocumentType.DNI, "87654321", "juan@test.com", "999888777",
                "Calle 1", "Lima", "Lima", "Surco", false, null,
                ContractedGoodType.SERVICIO, BigDecimal.ZERO, null, null,
                "Servicio delivery", ClaimType.QUEJA, "Demora en atención al cliente.", "Mejorar tiempos.", true
        );

        ClaimSubmissionResponse response = service.execute(cmd);

        assertThat(response.claimCode()).isEqualTo("JALDI-REC-2026-000007");
        assertThat(response.idempotentReplay()).isTrue();
        verify(repository, never()).nextCorrelativeForYear(anyInt());
        verify(mail, never()).sendConsumerConfirmation(any());
    }

    @Test
    void rejectsMinorWithoutParentName() {
        SubmitClaimCommand cmd = new SubmitClaimCommand(
                null, "Ana", ConsumerDocumentType.DNI, "12345678", "ana@test.com", "999888777",
                "Calle 1", "Lima", "Lima", "Surco", true, " ",
                ContractedGoodType.PRODUCTO, BigDecimal.TEN, null, null,
                "Producto", ClaimType.RECLAMO, "Detalle suficientemente largo.", "Pedido concreto.", true
        );

        assertThatThrownBy(() -> service.execute(cmd))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("apoderado");
    }
}
