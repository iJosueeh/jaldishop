package com.jaldishop.backend.claimsbook.application.service;

import com.jaldishop.backend.claimsbook.application.dto.ClaimSubmissionResponse;
import com.jaldishop.backend.claimsbook.application.dto.SubmitClaimCommand;
import com.jaldishop.backend.claimsbook.application.port.ClaimsBookMail;
import com.jaldishop.backend.claimsbook.application.port.OrderReferenceLookup;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ConsumerDocumentType;
import com.jaldishop.backend.claimsbook.domain.model.ClaimRecord;
import com.jaldishop.backend.claimsbook.domain.repository.ClaimsBookRepository;
import com.jaldishop.backend.claimsbook.domain.service.BusinessDaysCalculator;
import com.jaldishop.backend.shared.exception.BusinessRuleException;
import com.jaldishop.backend.shared.security.TextSanitizer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Service
public class SubmitClaimService {

    private static final Logger log = LoggerFactory.getLogger(SubmitClaimService.class);

    private final ClaimsBookRepository repository;
    private final OrderReferenceLookup orderLookup;
    private final BusinessDaysCalculator businessDaysCalculator;
    private final ClaimsBookMail mail;
    private final TaskExecutor mailExecutor;
    private final TransactionTemplate transaction;
    private final Clock clock;

    public SubmitClaimService(
            ClaimsBookRepository repository,
            OrderReferenceLookup orderLookup,
            BusinessDaysCalculator businessDaysCalculator,
            ClaimsBookMail mail,
            @Qualifier("claimsBookMailExecutor") TaskExecutor mailExecutor,
            TransactionTemplate transaction,
            Clock clock
    ) {
        this.repository = repository;
        this.orderLookup = orderLookup;
        this.businessDaysCalculator = businessDaysCalculator;
        this.mail = mail;
        this.mailExecutor = mailExecutor;
        this.transaction = transaction;
        this.clock = clock;
    }

    public ClaimSubmissionResponse execute(SubmitClaimCommand command) {
        validateBusinessRules(command);

        if (command.clientRequestId() != null) {
            Optional<ClaimRecord> existing = repository.findByClientRequestId(command.clientRequestId());
            if (existing.isPresent()) {
                ClaimRecord found = existing.get();
                return new ClaimSubmissionResponse(
                        found.getClaimCode(),
                        found.getStatus(),
                        found.getSubmittedAt(),
                        found.getMaxResponseDate(),
                        true
                );
            }
        }

        String normalizedOrderNumber = normalizeOptional(command.orderNumber(), 50);
        String normalizedStoreName = normalizeOptional(command.storeName(), 150);

        // Read-only order lookup outside the write transaction to keep sequence locks minimal.
        OrderReferenceLookup.OrderRef orderRef = normalizedOrderNumber != null
                ? orderLookup.findByOrderNumber(normalizedOrderNumber).orElse(null)
                : null;

        UUID resolvedOrderId = orderRef != null ? orderRef.orderId() : null;
        UUID resolvedStoreId = orderRef != null ? orderRef.storeId() : null;
        String resolvedStoreName = normalizedStoreName != null
                ? normalizedStoreName
                : (orderRef != null ? normalizeOptional(orderRef.storeName(), 150) : null);

        Instant now = clock.instant();
        int limaYear = now.atZone(BusinessDaysCalculator.LIMA_ZONE).getYear();
        LocalDate maxResponseDate = businessDaysCalculator.calculateMaxResponseDate(now);

        ClaimRecord saved = transaction.execute(status -> {
            if (command.clientRequestId() != null) {
                Optional<ClaimRecord> replay = repository.findByClientRequestId(command.clientRequestId());
                if (replay.isPresent()) {
                    return replay.get();
                }
            }

            long seq = repository.nextCorrelativeForYear(limaYear);
            String claimCode = String.format(Locale.ROOT, "JALDI-REC-%d-%06d", limaYear, seq);

            ClaimRecord record = new ClaimRecord(
                    UUID.randomUUID(),
                    claimCode,
                    command.clientRequestId(),
                    TextSanitizer.sanitizePlainText(command.fullName()),
                    command.documentType(),
                    TextSanitizer.sanitizePlainText(command.documentNumber()),
                    command.email().trim().toLowerCase(Locale.ROOT),
                    command.phone().replaceAll("\\s+", ""),
                    TextSanitizer.sanitizePlainText(command.address()),
                    TextSanitizer.sanitizePlainText(command.department()),
                    TextSanitizer.sanitizePlainText(command.province()),
                    TextSanitizer.sanitizePlainText(command.district()),
                    command.isMinor(),
                    command.isMinor() ? TextSanitizer.sanitizePlainText(command.parentName()) : null,
                    command.goodType(),
                    command.claimedAmount() != null ? command.claimedAmount() : BigDecimal.ZERO,
                    normalizedOrderNumber,
                    resolvedStoreName,
                    resolvedOrderId,
                    resolvedStoreId,
                    TextSanitizer.sanitizePlainText(command.goodDescription()),
                    command.claimType(),
                    TextSanitizer.sanitizePlainText(command.claimDetail()),
                    TextSanitizer.sanitizePlainText(command.consumerRequest()),
                    true,
                    ClaimStatus.PENDIENTE,
                    now,
                    maxResponseDate,
                    null,
                    null,
                    null,
                    null,
                    now
            );

            return repository.save(record);
        });

        if (saved == null) {
            throw new IllegalStateException("No se pudo registrar la hoja de reclamación.");
        }

        boolean isReplay = command.clientRequestId() != null && !saved.getSubmittedAt().equals(now);
        if (!isReplay) {
            dispatchSubmissionEmailsAsync(saved);
        }

        return new ClaimSubmissionResponse(
                saved.getClaimCode(),
                saved.getStatus(),
                saved.getSubmittedAt(),
                saved.getMaxResponseDate(),
                isReplay
        );
    }

    private void dispatchSubmissionEmailsAsync(ClaimRecord claim) {
        try {
            mailExecutor.execute(() -> {
                try {
                    mail.sendConsumerConfirmation(claim);
                } catch (RuntimeException ex) {
                    log.warn("No se pudo enviar constancia al consumidor para {}", claim.getClaimCode());
                }
                try {
                    mail.sendInternalNotification(claim);
                } catch (RuntimeException ex) {
                    log.warn("No se pudo enviar notificación interna para {}", claim.getClaimCode());
                }
            });
        } catch (TaskRejectedException full) {
            log.warn("Cola de correos llena; no se pudo encolar notificación para {}", claim.getClaimCode());
        }
    }

    private void validateBusinessRules(SubmitClaimCommand command) {
        if (!command.acceptTerms()) {
            throw new BusinessRuleException(
                    "CLAIMS_BOOK_TERMS_REQUIRED",
                    "Debe declarar que los datos consignados son verdaderos conforme a ley."
            );
        }
        if (command.isMinor() && (command.parentName() == null || command.parentName().isBlank())) {
            throw new BusinessRuleException(
                    "CLAIMS_BOOK_PARENT_REQUIRED",
                    "Como menor de edad, debe indicar el nombre del padre, madre o apoderado."
            );
        }
        String doc = command.documentNumber() == null ? "" : command.documentNumber().trim();
        if (command.documentType() == ConsumerDocumentType.DNI && !doc.matches("^\\d{8}$")) {
            throw new BusinessRuleException("CLAIMS_BOOK_INVALID_DNI", "El DNI debe contener 8 dígitos numéricos.");
        }
        if (command.documentType() == ConsumerDocumentType.RUC && !doc.matches("^\\d{11}$")) {
            throw new BusinessRuleException("CLAIMS_BOOK_INVALID_RUC", "El RUC debe contener 11 dígitos numéricos.");
        }
        if (command.email().contains("\r") || command.email().contains("\n")) {
            throw new BusinessRuleException("CLAIMS_BOOK_INVALID_EMAIL", "Correo electrónico inválido.");
        }
    }

    private static String normalizeOptional(String raw, int maxLength) {
        if (raw == null) {
            return null;
        }
        String clean = TextSanitizer.sanitizePlainText(raw);
        if (clean == null || clean.isBlank()) {
            return null;
        }
        return clean.length() > maxLength ? clean.substring(0, maxLength) : clean;
    }
}
