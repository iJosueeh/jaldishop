package com.jaldishop.backend.claimsbook.application.service;

import com.jaldishop.backend.claimsbook.application.dto.AdminClaimDetailResponse;
import com.jaldishop.backend.claimsbook.application.dto.AdminClaimPiiResponse;
import com.jaldishop.backend.claimsbook.application.dto.AdminClaimSummaryResponse;
import com.jaldishop.backend.claimsbook.application.dto.AdminClaimsSummaryMetricsResponse;
import com.jaldishop.backend.claimsbook.application.port.ClaimsBookMail;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.model.ClaimRecord;
import com.jaldishop.backend.claimsbook.domain.repository.ClaimsBookRepository;
import com.jaldishop.backend.claimsbook.domain.service.BusinessDaysCalculator;
import com.jaldishop.backend.identity.application.service.AdminAuditService;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import com.jaldishop.backend.shared.security.TextSanitizer;
import com.jaldishop.backend.shared.web.dto.CustomerPageResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.BufferedWriter;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@Service
public class AdminClaimsBookService {

    private static final Logger log = LoggerFactory.getLogger(AdminClaimsBookService.class);
    private static final int MAX_EXPORT_ROWS = 50_000;
    private static final DateTimeFormatter LIMA_TS_FORMATTER =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(BusinessDaysCalculator.LIMA_ZONE);

    private final ClaimsBookRepository repository;
    private final BusinessDaysCalculator businessDaysCalculator;
    private final ClaimsBookMail mail;
    private final TaskExecutor mailExecutor;
    private final AdminAuditService auditService;
    private final TransactionTemplate transaction;
    private final Clock clock;

    public AdminClaimsBookService(
            ClaimsBookRepository repository,
            BusinessDaysCalculator businessDaysCalculator,
            ClaimsBookMail mail,
            @Qualifier("claimsBookMailExecutor") TaskExecutor mailExecutor,
            AdminAuditService auditService,
            TransactionTemplate transaction,
            Clock clock
    ) {
        this.repository = repository;
        this.businessDaysCalculator = businessDaysCalculator;
        this.mail = mail;
        this.mailExecutor = mailExecutor;
        this.auditService = auditService;
        this.transaction = transaction;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public CustomerPageResponse<AdminClaimSummaryResponse> list(
            ClaimStatus status,
            ClaimType claimType,
            LocalDate fromDate,
            LocalDate toDate,
            String query,
            int page,
            int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        Pageable pageable = PageRequest.of(safePage, safeSize);

        Instant fromInclusive = fromDate != null ? fromDate.atStartOfDay(BusinessDaysCalculator.LIMA_ZONE).toInstant() : null;
        Instant toExclusive = toDate != null ? toDate.plusDays(1).atStartOfDay(BusinessDaysCalculator.LIMA_ZONE).toInstant() : null;
        LocalDate todayLima = clock.instant().atZone(BusinessDaysCalculator.LIMA_ZONE).toLocalDate();

        Page<ClaimsBookRepository.ClaimSummaryProjection> result = repository.searchSummaries(
                status, claimType, fromInclusive, toExclusive, normalizeQuery(query), pageable
        );

        List<AdminClaimSummaryResponse> items = result.getContent().stream()
                .map(row -> new AdminClaimSummaryResponse(
                        row.id(),
                        row.claimCode(),
                        row.fullName(),
                        row.documentType() != null ? row.documentType().name() : null,
                        maskDocument(row.documentNumber()),
                        maskEmail(row.email()),
                        row.goodType() != null ? row.goodType().name() : null,
                        row.claimedAmount(),
                        row.orderNumber(),
                        row.storeName(),
                        row.claimType(),
                        row.status(),
                        row.submittedAt(),
                        row.maxResponseDate(),
                        businessDaysCalculator.remainingBusinessDays(row.maxResponseDate(), todayLima),
                        row.respondedAt()
                ))
                .toList();

        return new CustomerPageResponse<>(
                items,
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages()
        );
    }

    @Transactional(readOnly = true)
    public AdminClaimsSummaryMetricsResponse getSummaryMetrics() {
        LocalDate todayLima = clock.instant().atZone(BusinessDaysCalculator.LIMA_ZONE).toLocalDate();
        LocalDate soonThreshold = businessDaysCalculator.addBusinessDays(todayLima, 3);
        ClaimsBookRepository.SlaMetrics metrics = repository.computeSlaMetrics(todayLima, soonThreshold);
        return new AdminClaimsSummaryMetricsResponse(
                metrics.pendingCount(),
                metrics.inReviewCount(),
                metrics.dueSoonCount(),
                metrics.overdueCount(),
                metrics.respondedCount()
        );
    }

    @Transactional(readOnly = true)
    public AdminClaimDetailResponse getDetail(UUID id) {
        ClaimRecord record = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("CLAIMS_BOOK_NOT_FOUND", "Reclamo no encontrado."));
        LocalDate todayLima = clock.instant().atZone(BusinessDaysCalculator.LIMA_ZONE).toLocalDate();
        return toDetailResponse(record, businessDaysCalculator.remainingBusinessDays(record.getMaxResponseDate(), todayLima));
    }

    public AdminClaimPiiResponse revealPii(
            UUID id,
            UUID adminId,
            String adminEmail,
            String ipAddress
    ) {
        ClaimRecord record = transaction.execute(txStatus -> {
            ClaimRecord found = repository.findById(id)
                    .orElseThrow(() -> new ResourceNotFoundException("CLAIMS_BOOK_NOT_FOUND", "Reclamo no encontrado."));
            auditService.logSuccess(
                    adminId,
                    adminEmail,
                    "CLAIMS_BOOK_PII_REVEAL",
                    "CLAIMS_BOOK",
                    found.getId(),
                    ipAddress,
                    "claimCode=" + found.getClaimCode()
            );
            return found;
        });
        if (record == null) {
            throw new ResourceNotFoundException("CLAIMS_BOOK_NOT_FOUND", "Reclamo no encontrado.");
        }
        return new AdminClaimPiiResponse(
                record.getFullName(),
                record.getDocumentNumber(),
                record.getEmail(),
                record.getPhone(),
                record.getAddress(),
                record.getParentName()
        );
    }

    public AdminClaimDetailResponse updateStatus(
            UUID id,
            ClaimStatus targetStatus,
            UUID adminId,
            String adminEmail,
            String ipAddress
    ) {
        Instant now = clock.instant();
        ClaimRecord updated = transaction.execute(txStatus -> {
            ClaimRecord record = repository.findById(id)
                    .orElseThrow(() -> new ResourceNotFoundException("CLAIMS_BOOK_NOT_FOUND", "Reclamo no encontrado."));
            record.transitionStatus(targetStatus, now);
            ClaimRecord saved = repository.save(record);
            auditService.logSuccess(
                    adminId,
                    adminEmail,
                    "CLAIMS_BOOK_STATUS_UPDATE",
                    "CLAIMS_BOOK",
                    saved.getId(),
                    ipAddress,
                    "claimCode=" + saved.getClaimCode() + ", status=" + saved.getStatus()
            );
            return saved;
        });

        LocalDate todayLima = now.atZone(BusinessDaysCalculator.LIMA_ZONE).toLocalDate();
        return toDetailResponse(updated, businessDaysCalculator.remainingBusinessDays(updated.getMaxResponseDate(), todayLima));
    }

    public AdminClaimDetailResponse respond(
            UUID id,
            String officialResponse,
            ClaimStatus targetStatus,
            UUID adminId,
            String adminEmail,
            String ipAddress
    ) {
        String cleanResponse = TextSanitizer.sanitizePlainText(officialResponse);
        Instant now = clock.instant();

        ClaimRecord updated = transaction.execute(txStatus -> {
            ClaimRecord record = repository.findById(id)
                    .orElseThrow(() -> new ResourceNotFoundException("CLAIMS_BOOK_NOT_FOUND", "Reclamo no encontrado."));
            record.recordOfficialResponse(cleanResponse, targetStatus, adminId, adminEmail, now);
            ClaimRecord saved = repository.save(record);
            auditService.logSuccess(
                    adminId,
                    adminEmail,
                    "CLAIMS_BOOK_RESPOND",
                    "CLAIMS_BOOK",
                    saved.getId(),
                    ipAddress,
                    "claimCode=" + saved.getClaimCode() + ", status=" + saved.getStatus()
            );
            return saved;
        });

        if (updated != null) {
            dispatchResponseEmailAsync(updated);
        }

        LocalDate todayLima = now.atZone(BusinessDaysCalculator.LIMA_ZONE).toLocalDate();
        return toDetailResponse(updated, businessDaysCalculator.remainingBusinessDays(updated.getMaxResponseDate(), todayLima));
    }

    @Transactional(readOnly = true)
    public void exportCsv(
            OutputStream outputStream,
            ClaimStatus status,
            ClaimType claimType,
            LocalDate fromDate,
            LocalDate toDate,
            String query
    ) throws IOException {
        Instant fromInclusive = fromDate != null ? fromDate.atStartOfDay(BusinessDaysCalculator.LIMA_ZONE).toInstant() : null;
        Instant toExclusive = toDate != null ? toDate.plusDays(1).atStartOfDay(BusinessDaysCalculator.LIMA_ZONE).toInstant() : null;

        // Write UTF-8 BOM for Excel / INDECOPI compatibility
        outputStream.write(new byte[]{(byte) 0xEF, (byte) 0xBB, (byte) 0xBF});

        BufferedWriter writer = new BufferedWriter(new OutputStreamWriter(outputStream, StandardCharsets.UTF_8));
        writer.write("Codigo,FechaRegistroLima,FechaLimiteLegal,Estado,Tipo,Bien,MontoReclamado,Orden,Tienda,DocumentoTipo,DocumentoNumero,Consumidor,Email,Telefono,Departamento,Provincia,Distrito,DescripcionBien,DetalleHechos,PedidoConsumidor,RespuestaOficial,FechaRespuestaLima,RespondidoPor\r\n");

        repository.streamForExport(status, claimType, fromInclusive, toExclusive, normalizeQuery(query), MAX_EXPORT_ROWS, claim -> {
            try {
                writer.write(csvRow(claim));
            } catch (IOException ex) {
                throw new IllegalStateException("Error al escribir fila CSV", ex);
            }
        });
        writer.flush();
    }

    private String csvRow(ClaimRecord c) {
        return String.join(",",
                csvCell(c.getClaimCode()),
                csvCell(LIMA_TS_FORMATTER.format(c.getSubmittedAt())),
                csvCell(c.getMaxResponseDate().toString()),
                csvCell(c.getStatus().name()),
                csvCell(c.getClaimType().name()),
                csvCell(c.getGoodType().name()),
                csvCell(c.getClaimedAmount() != null ? c.getClaimedAmount().toPlainString() : "0.00"),
                csvCell(c.getOrderNumber()),
                csvCell(c.getStoreName()),
                csvCell(c.getDocumentType().name()),
                csvCell(c.getDocumentNumber()),
                csvCell(c.getFullName()),
                csvCell(c.getEmail()),
                csvCell(c.getPhone()),
                csvCell(c.getDepartment()),
                csvCell(c.getProvince()),
                csvCell(c.getDistrict()),
                csvCell(c.getGoodDescription()),
                csvCell(c.getClaimDetail()),
                csvCell(c.getConsumerRequest()),
                csvCell(c.getOfficialResponse()),
                csvCell(c.getRespondedAt() != null ? LIMA_TS_FORMATTER.format(c.getRespondedAt()) : ""),
                csvCell(c.getRespondedByName())
        ) + "\r\n";
    }

    /**
     * Neutralizes CSV / Excel DDE formula injection (=, +, -, @, tab, CR) and escapes quotes.
     */
    static String csvCell(String value) {
        if (value == null) {
            return "\"\"";
        }
        String sanitized = value.replace("\r\n", " ").replace("\n", " ").replace("\r", " ");
        if (!sanitized.isEmpty()) {
            char first = sanitized.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t') {
                sanitized = "'" + sanitized;
            }
        }
        return "\"" + sanitized.replace("\"", "\"\"") + "\"";
    }

    private void dispatchResponseEmailAsync(ClaimRecord claim) {
        try {
            mailExecutor.execute(() -> {
                try {
                    mail.sendOfficialResponse(claim);
                } catch (RuntimeException ex) {
                    log.warn("No se pudo enviar respuesta oficial por correo para {}", claim.getClaimCode());
                }
            });
        } catch (TaskRejectedException full) {
            log.warn("Cola de correos llena; no se pudo encolar respuesta para {}", claim.getClaimCode());
        }
    }

    private static String normalizeQuery(String query) {
        if (query == null || query.isBlank()) {
            return null;
        }
        return query.trim();
    }

    private static String maskDocument(String doc) {
        if (doc == null || doc.length() <= 4) {
            return "••••";
        }
        return "••••" + doc.substring(doc.length() - 4);
    }

    private static String maskEmail(String email) {
        if (email == null) {
            return null;
        }
        int at = email.indexOf('@');
        if (at <= 1) {
            return "***" + (at >= 0 ? email.substring(at) : "");
        }
        return email.charAt(0) + "***" + email.substring(at);
    }

    private static String maskPhone(String phone) {
        if (phone == null || phone.length() <= 3) {
            return "•••";
        }
        return "••••••" + phone.substring(phone.length() - 3);
    }

    private static String maskName(String fullName) {
        if (fullName == null || fullName.isBlank()) {
            return fullName;
        }
        String[] parts = fullName.trim().split("\\s+");
        if (parts.length <= 1) {
            return fullName;
        }
        StringBuilder sb = new StringBuilder(parts[0]);
        for (int i = 1; i < parts.length; i++) {
            if (!parts[i].isEmpty()) {
                sb.append(' ').append(parts[i].charAt(0)).append('.');
            }
        }
        return sb.toString();
    }

    private AdminClaimDetailResponse toDetailResponse(ClaimRecord record, int remainingBusinessDays) {
        return new AdminClaimDetailResponse(
                record.getId(),
                record.getClaimCode(),
                maskName(record.getFullName()),
                record.getDocumentType(),
                maskDocument(record.getDocumentNumber()),
                maskEmail(record.getEmail()),
                maskPhone(record.getPhone()),
                "••••••••••••",
                record.getDepartment(),
                record.getProvince(),
                record.getDistrict(),
                record.isMinor(),
                record.getParentName() != null ? maskName(record.getParentName()) : null,
                record.getGoodType(),
                record.getClaimedAmount(),
                record.getOrderNumber(),
                record.getStoreName(),
                record.getOrderId(),
                record.getStoreId(),
                record.getGoodDescription(),
                record.getClaimType(),
                record.getClaimDetail(),
                record.getConsumerRequest(),
                record.getStatus(),
                record.getSubmittedAt(),
                record.getMaxResponseDate(),
                remainingBusinessDays,
                record.getOfficialResponse(),
                record.getRespondedBy(),
                record.getRespondedByName(),
                record.getRespondedAt(),
                record.getUpdatedAt()
        );
    }
}
