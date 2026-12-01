package com.jaldishop.backend.claimsbook.application.service;

import com.jaldishop.backend.claimsbook.application.port.ClaimsBookMail;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ConsumerDocumentType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;
import com.jaldishop.backend.claimsbook.domain.model.ClaimRecord;
import com.jaldishop.backend.claimsbook.domain.repository.ClaimsBookRepository;
import com.jaldishop.backend.claimsbook.domain.service.BusinessDaysCalculator;
import com.jaldishop.backend.identity.application.service.AdminAuditService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.task.SyncTaskExecutor;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminClaimsBookServiceTest {

    @Mock
    private ClaimsBookRepository repository;
    @Mock
    private ClaimsBookMail mail;
    @Mock
    private AdminAuditService auditService;
    @Mock
    private TransactionTemplate transactionTemplate;

    private AdminClaimsBookService service;

    @BeforeEach
    void setUp() {
        Clock fixedClock = Clock.fixed(Instant.parse("2026-11-05T15:00:00Z"), ZoneOffset.UTC);
        service = new AdminClaimsBookService(
                repository,
                new BusinessDaysCalculator(Set.of()),
                mail,
                new SyncTaskExecutor(),
                auditService,
                transactionTemplate,
                fixedClock
        );
    }

    @Test
    void respondUpdatesStatusRecordsAuditAndSendsOfficialEmail() {
        when(transactionTemplate.execute(any())).thenAnswer(inv -> {
            TransactionCallback<?> cb = inv.getArgument(0);
            return cb.doInTransaction(mock(TransactionStatus.class));
        });

        UUID id = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        ClaimRecord claim = new ClaimRecord(
                id, "JALDI-REC-2026-000001", null, "Juan Perez", ConsumerDocumentType.DNI, "12345678",
                "juan@test.com", "999888777", "Av. Lima 100", "Lima", "Lima", "Miraflores",
                false, null, ContractedGoodType.PRODUCTO, BigDecimal.TEN, null, null, null, null,
                "Producto", ClaimType.RECLAMO, "Detalle del reclamo.", "Solución solicitada.",
                true, ClaimStatus.PENDIENTE, Instant.parse("2026-11-02T15:00:00Z"),
                LocalDate.of(2026, 11, 23), null, null, null, null, Instant.parse("2026-11-02T15:00:00Z")
        );
        when(repository.findById(id)).thenReturn(Optional.of(claim));
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var detail = service.respond(id, "Se realizó el reembolso.", ClaimStatus.RESPONDIDO, adminId, "legal@jaldishop.com", "10.0.0.1");

        assertThat(detail.status()).isEqualTo(ClaimStatus.RESPONDIDO);
        assertThat(detail.officialResponse()).isEqualTo("Se realizó el reembolso.");
        verify(auditService).logSuccess(eq(adminId), eq("legal@jaldishop.com"), eq("CLAIMS_BOOK_RESPOND"), eq("CLAIMS_BOOK"), eq(id), eq("10.0.0.1"), any());
        verify(mail).sendOfficialResponse(claim);
    }

    @Test
    void exportCsvNeutralizesFormulaInjectionAndIncludesUtf8Bom() throws Exception {
        ClaimRecord dangerousClaim = new ClaimRecord(
                UUID.randomUUID(), "JALDI-REC-2026-000009", null, "=CMD('calc')", ConsumerDocumentType.DNI, "12345678",
                "user@test.com", "999888777", "Av. Lima 100", "Lima", "Lima", "Miraflores",
                false, null, ContractedGoodType.PRODUCTO, BigDecimal.TEN, null, null, null, null,
                "+SUM(1,2)", ClaimType.RECLAMO, "@evil", "-1+1",
                true, ClaimStatus.PENDIENTE, Instant.parse("2026-11-02T15:00:00Z"),
                LocalDate.of(2026, 11, 23), null, null, null, null, Instant.parse("2026-11-02T15:00:00Z")
        );

        doAnswer(inv -> {
            Consumer<ClaimRecord> consumer = inv.getArgument(6);
            consumer.accept(dangerousClaim);
            return 1;
        }).when(repository).streamForExport(any(), any(), any(), any(), any(), anyInt(), any());

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        service.exportCsv(out, null, null, null, null, null);

        byte[] bytes = out.toByteArray();
        assertThat(bytes[0]).isEqualTo((byte) 0xEF);
        assertThat(bytes[1]).isEqualTo((byte) 0xBB);
        assertThat(bytes[2]).isEqualTo((byte) 0xBF);

        String csv = out.toString(StandardCharsets.UTF_8);
        assertThat(csv).contains("\"'=CMD('calc')\"");
        assertThat(csv).contains("\"'+SUM(1,2)\"");
        assertThat(csv).contains("\"'@evil\"");
        assertThat(csv).contains("\"'-1+1\"");
    }

    @Test
    void getDetailMasksPiiAndRevealPiiLogsAudit() {
        when(transactionTemplate.execute(any())).thenAnswer(inv -> {
            TransactionCallback<?> cb = inv.getArgument(0);
            return cb.doInTransaction(mock(TransactionStatus.class));
        });

        UUID id = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        ClaimRecord claim = new ClaimRecord(
                id, "JALDI-REC-2026-000010", null, "Josue Royer Tanta", ConsumerDocumentType.DNI, "73026305",
                "royer@gmail.com", "987654321", "Av. Larco 123", "Lima", "Lima", "Miraflores",
                false, null, ContractedGoodType.PRODUCTO, BigDecimal.TEN, null, null, null, null,
                "Producto", ClaimType.RECLAMO, "Detalle del reclamo.", "Solución solicitada.",
                true, ClaimStatus.PENDIENTE, Instant.parse("2026-11-02T15:00:00Z"),
                LocalDate.of(2026, 11, 23), null, null, null, null, Instant.parse("2026-11-02T15:00:00Z")
        );
        when(repository.findById(id)).thenReturn(Optional.of(claim));

        var masked = service.getDetail(id);
        assertThat(masked.documentNumber()).isEqualTo("••••6305");
        assertThat(masked.email()).isEqualTo("r***@gmail.com");
        assertThat(masked.phone()).isEqualTo("••••••321");
        assertThat(masked.address()).isEqualTo("••••••••••••");

        var revealed = service.revealPii(id, adminId, "legal@jaldishop.com", "10.0.0.1");
        assertThat(revealed.documentNumber()).isEqualTo("73026305");
        assertThat(revealed.email()).isEqualTo("royer@gmail.com");
        assertThat(revealed.address()).isEqualTo("Av. Larco 123");
        verify(auditService).logSuccess(eq(adminId), eq("legal@jaldishop.com"), eq("CLAIMS_BOOK_PII_REVEAL"), eq("CLAIMS_BOOK"), eq(id), eq("10.0.0.1"), any());
    }
}
