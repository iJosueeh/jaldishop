package com.jaldishop.backend.payment.application.reconciliation;

import com.jaldishop.backend.ordering.domain.repository.OrderRepository;
import com.jaldishop.backend.payment.application.gateway.MercadoPagoGateway;
import com.jaldishop.backend.payment.application.gateway.MercadoPagoResourceValidator;
import com.jaldishop.backend.payment.application.gateway.dto.OrderQueryResult;
import com.jaldishop.backend.payment.application.webhook.PaymentWebhookPersistenceService;
import com.jaldishop.backend.payment.domain.enums.PaymentMethod;
import com.jaldishop.backend.payment.domain.enums.PaymentProvider;
import com.jaldishop.backend.payment.domain.enums.PaymentStatus;
import com.jaldishop.backend.payment.domain.model.Payment;
import com.jaldishop.backend.payment.domain.model.PaymentAttempt;
import com.jaldishop.backend.payment.domain.repository.PaymentAttemptRepository;
import com.jaldishop.backend.payment.domain.repository.PaymentIncidenceRepository;
import com.jaldishop.backend.payment.domain.repository.PaymentRepository;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class PaymentOrderReconciliationCooldownTest {

    private final PaymentRepository paymentRepository = mock(PaymentRepository.class);
    private final PaymentAttemptRepository paymentAttemptRepository = mock(PaymentAttemptRepository.class);
    private final MercadoPagoGateway mercadoPagoGateway = mock(MercadoPagoGateway.class);
    private final PaymentWebhookPersistenceService persistenceService = mock(PaymentWebhookPersistenceService.class);
    private final PaymentReconciliationProcessor commercialProcessor = mock(PaymentReconciliationProcessor.class);
    private final OrderRepository orderRepository = mock(OrderRepository.class);
    private final PlatformTransactionManager transactionManager = mock(PlatformTransactionManager.class);
    private final MercadoPagoResourceValidator resourceValidator = mock(MercadoPagoResourceValidator.class);
    private final PaymentIncidenceRepository incidenceRepository = mock(PaymentIncidenceRepository.class);

    PaymentOrderReconciliationCooldownTest() {
        when(transactionManager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
    }

    @Test
    void orderOpenDefersNextClaimByConfiguredCooldownAndSurvivesReleaseLeaseOnError() {
        PaymentOrderReconciliationProcessor processor = new PaymentOrderReconciliationProcessor(
                paymentRepository,
                paymentAttemptRepository,
                mercadoPagoGateway,
                persistenceService,
                commercialProcessor,
                orderRepository,
                transactionManager,
                resourceValidator,
                incidenceRepository,
                20
        );

        UUID paymentId = UUID.randomUUID();
        Payment payment = mock(Payment.class);
        when(payment.getId()).thenReturn(paymentId);
        when(payment.getStatus()).thenReturn(PaymentStatus.PENDING);

        PaymentAttempt attempt = PaymentAttempt.create(
                paymentId, 1, PaymentProvider.MERCADO_PAGO, PaymentMethod.CARD, "cooldown-key", "ORDERS"
        );
        attempt.recordOrder("ORD-COOLDOWN-1", "https://checkout.test");

        when(paymentRepository.findByIdForUpdate(paymentId)).thenReturn(Optional.of(payment));
        when(paymentAttemptRepository.findById(attempt.getId())).thenReturn(Optional.of(attempt));
        when(paymentAttemptRepository.findByIdForUpdate(attempt.getId())).thenReturn(Optional.of(attempt));

        UUID worker1 = UUID.randomUUID();
        OrderReconciliationClaimResult claim1 = processor.claimAttempt(
                attempt.getId(), worker1, Duration.ofMinutes(5), Instant.now()
        );
        assertTrue(claim1.claimed());

        OrderQueryResult openOrder = new OrderQueryResult(
                "ORD-COOLDOWN-1",
                "created",
                "waiting_payment",
                BigDecimal.TEN,
                BigDecimal.TEN,
                paymentId.toString(),
                List.of(),
                123L,
                false
        );

        Instant beforeConsolidate = Instant.now();
        OrderReconciliationCandidateResult result = processor.consolidateOrderReconciliation(
                claim1, openOrder, worker1, Instant.now()
        );
        assertEquals(OrderReconciliationCandidateResult.Status.SUCCESS_ORDER_OPEN, result.status());

        // Simula el finally de PaymentReconciliationService.reconcileOrderAttempt
        processor.releaseLeaseOnError(attempt.getId(), worker1, Instant.now());

        assertNull(attempt.getReconciliationClaimToken());
        assertNotNull(attempt.getReconciliationLeaseExpiresAt());
        assertFalse(attempt.getReconciliationLeaseExpiresAt().isBefore(beforeConsolidate.plusSeconds(18)));

        // Un poll HTTP inmediato (1-3s después) con otro workerToken debe ser omitido por el cooldown
        UUID worker2 = UUID.randomUUID();
        OrderReconciliationClaimResult claim2 = processor.claimAttempt(
                attempt.getId(), worker2, Duration.ofMinutes(5), Instant.now()
        );
        assertFalse(claim2.claimed());
    }

    @Test
    void zeroCooldownReleasesLeaseImmediatelyOnOrderOpen() {
        PaymentOrderReconciliationProcessor processor = new PaymentOrderReconciliationProcessor(
                paymentRepository,
                paymentAttemptRepository,
                mercadoPagoGateway,
                persistenceService,
                commercialProcessor,
                orderRepository,
                transactionManager,
                resourceValidator,
                incidenceRepository,
                0
        );

        UUID paymentId = UUID.randomUUID();
        Payment payment = mock(Payment.class);
        when(payment.getId()).thenReturn(paymentId);
        when(payment.getStatus()).thenReturn(PaymentStatus.PENDING);

        PaymentAttempt attempt = PaymentAttempt.create(
                paymentId, 1, PaymentProvider.MERCADO_PAGO, PaymentMethod.CARD, "no-cooldown-key", "ORDERS"
        );
        attempt.recordOrder("ORD-COOLDOWN-0", "https://checkout.test");

        when(paymentRepository.findByIdForUpdate(paymentId)).thenReturn(Optional.of(payment));
        when(paymentAttemptRepository.findById(attempt.getId())).thenReturn(Optional.of(attempt));
        when(paymentAttemptRepository.findByIdForUpdate(attempt.getId())).thenReturn(Optional.of(attempt));

        UUID worker1 = UUID.randomUUID();
        OrderReconciliationClaimResult claim1 = processor.claimAttempt(
                attempt.getId(), worker1, Duration.ofMinutes(5), Instant.now()
        );
        assertTrue(claim1.claimed());

        OrderQueryResult openOrder = new OrderQueryResult(
                "ORD-COOLDOWN-0", "created", "waiting_payment", BigDecimal.TEN, BigDecimal.TEN, paymentId.toString(), List.of(), 123L, false
        );
        processor.consolidateOrderReconciliation(claim1, openOrder, worker1, Instant.now());

        assertNull(attempt.getReconciliationClaimToken());
        assertNull(attempt.getReconciliationLeaseExpiresAt());
    }
}
