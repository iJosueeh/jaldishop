package com.jaldishop.backend.claimsbook.infrastructure.persistence.adapter;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ConsumerDocumentType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;
import com.jaldishop.backend.claimsbook.domain.model.ClaimRecord;
import com.jaldishop.backend.claimsbook.infrastructure.persistence.entity.ClaimRecordEntity;
import com.jaldishop.backend.claimsbook.infrastructure.persistence.repository.SpringDataClaimsBookRepository;
import com.jaldishop.backend.shared.security.crypto.CryptoService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JpaClaimsBookRepositoryAdapterTest {

    @Mock
    private SpringDataClaimsBookRepository jpaRepository;
    @Mock
    private JdbcTemplate jdbcTemplate;
    @Mock
    private EntityManager entityManager;

    private CryptoService cryptoService;
    private JpaClaimsBookRepositoryAdapter adapter;

    @BeforeEach
    void setUp() {
        cryptoService = new CryptoService("test-master-secret-key-for-claims-book-encryption-2026");
        adapter = new JpaClaimsBookRepositoryAdapter(jpaRepository, jdbcTemplate, entityManager, cryptoService);
    }

    @Test
    void encryptsPiiOnSaveWithBlindIndexAndDecryptsOnRead() {
        when(jpaRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        ClaimRecord domain = new ClaimRecord(
                UUID.randomUUID(), "JALDI-REC-2026-000001", null,
                "Josue Royer Tanta", ConsumerDocumentType.DNI, "73026305",
                "royer@gmail.com", "987654321", "Av. Larco 123",
                "Lima", "Lima", "Miraflores", false, null,
                ContractedGoodType.PRODUCTO, BigDecimal.TEN, null, null, null, null,
                "Producto", ClaimType.RECLAMO, "Detalle.", "Pedido.",
                true, ClaimStatus.PENDIENTE, Instant.now(), LocalDate.of(2026, 11, 23),
                null, null, null, null, Instant.now()
        );

        ClaimRecord savedDomain = adapter.save(domain);

        ArgumentCaptor<ClaimRecordEntity> entityCaptor = ArgumentCaptor.forClass(ClaimRecordEntity.class);
        verify(jpaRepository).save(entityCaptor.capture());
        ClaimRecordEntity stored = entityCaptor.getValue();

        assertThat(stored.getDocumentNumber()).isNotEqualTo("73026305");
        assertThat(stored.getEmail()).isNotEqualTo("royer@gmail.com");
        assertThat(stored.getPhone()).isNotEqualTo("987654321");
        assertThat(stored.getAddress()).isNotEqualTo("Av. Larco 123");
        assertThat(stored.getDocumentNumberBlindIndex()).isEqualTo(cryptoService.blindIndex("73026305"));

        when(jpaRepository.findByClaimCodeIgnoreCase("JALDI-REC-2026-000001")).thenReturn(Optional.of(stored));
        Optional<ClaimRecord> loaded = adapter.findByClaimCodeIgnoreCase("JALDI-REC-2026-000001");
        assertThat(loaded).isPresent();
        assertThat(loaded.get().getDocumentNumber()).isEqualTo("73026305");
        assertThat(loaded.get().getEmail()).isEqualTo("royer@gmail.com");
        assertThat(loaded.get().getPhone()).isEqualTo("987654321");
        assertThat(loaded.get().getAddress()).isEqualTo("Av. Larco 123");
        assertThat(savedDomain.getDocumentNumber()).isEqualTo("73026305");
    }
}
