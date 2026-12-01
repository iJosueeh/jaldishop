package com.jaldishop.backend.claimsbook.infrastructure.persistence.adapter;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.model.ClaimRecord;
import com.jaldishop.backend.claimsbook.domain.repository.ClaimsBookRepository;
import com.jaldishop.backend.claimsbook.infrastructure.persistence.entity.ClaimRecordEntity;
import com.jaldishop.backend.claimsbook.infrastructure.persistence.repository.SpringDataClaimsBookRepository;
import com.jaldishop.backend.shared.security.crypto.CryptoService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;

@Component
public class JpaClaimsBookRepositoryAdapter implements ClaimsBookRepository {

    private static final int EXPORT_BATCH_SIZE = 500;

    private final SpringDataClaimsBookRepository jpaRepository;
    private final JdbcTemplate jdbcTemplate;
    private final EntityManager entityManager;
    private final CryptoService cryptoService;

    public JpaClaimsBookRepositoryAdapter(
            SpringDataClaimsBookRepository jpaRepository,
            JdbcTemplate jdbcTemplate,
            EntityManager entityManager,
            CryptoService cryptoService
    ) {
        this.jpaRepository = jpaRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.entityManager = entityManager;
        this.cryptoService = cryptoService;
    }

    @Override
    public long nextCorrelativeForYear(int year) {
        Long correlative = jdbcTemplate.queryForObject(
                """
                INSERT INTO claims_book_sequences (year, last_correlative, updated_at)
                VALUES (?, 1, CURRENT_TIMESTAMP)
                ON CONFLICT (year) DO UPDATE
                SET last_correlative = claims_book_sequences.last_correlative + 1,
                    updated_at = CURRENT_TIMESTAMP
                RETURNING last_correlative
                """,
                Long.class,
                year
        );
        if (correlative == null) {
            throw new IllegalStateException("No se pudo generar el correlativo del Libro de Reclamaciones.");
        }
        return correlative;
    }

    @Override
    public ClaimRecord save(ClaimRecord record) {
        ClaimRecordEntity entity = toEntity(record);
        ClaimRecordEntity saved = jpaRepository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<ClaimRecord> findById(UUID id) {
        return jpaRepository.findById(id).map(this::toDomain);
    }

    @Override
    public Optional<ClaimRecord> findByClaimCodeIgnoreCase(String claimCode) {
        return jpaRepository.findByClaimCodeIgnoreCase(claimCode).map(this::toDomain);
    }

    @Override
    public Optional<ClaimRecord> findByClientRequestId(UUID clientRequestId) {
        return jpaRepository.findByClientRequestId(clientRequestId).map(this::toDomain);
    }

    @Override
    public Page<ClaimSummaryProjection> searchSummaries(
            ClaimStatus status,
            ClaimType claimType,
            Instant fromInclusive,
            Instant toExclusive,
            String query,
            Pageable pageable
    ) {
        CriteriaBuilder cb = entityManager.getCriteriaBuilder();

        CriteriaQuery<ClaimSummaryProjection> dataQuery = cb.createQuery(ClaimSummaryProjection.class);
        Root<ClaimRecordEntity> root = dataQuery.from(ClaimRecordEntity.class);
        List<Predicate> predicates = buildPredicates(cb, root, status, claimType, fromInclusive, toExclusive, query);
        dataQuery.select(cb.construct(
                        ClaimSummaryProjection.class,
                        root.get("id"),
                        root.get("claimCode"),
                        root.get("fullName"),
                        root.get("documentType"),
                        root.get("documentNumber"),
                        root.get("email"),
                        root.get("goodType"),
                        root.get("claimedAmount"),
                        root.get("orderNumber"),
                        root.get("storeName"),
                        root.get("claimType"),
                        root.get("status"),
                        root.get("submittedAt"),
                        root.get("maxResponseDate"),
                        root.get("respondedAt")
                ))
                .where(predicates.toArray(Predicate[]::new))
                .orderBy(cb.desc(root.get("submittedAt")));

        List<ClaimSummaryProjection> rawItems = entityManager.createQuery(dataQuery)
                .setFirstResult((int) pageable.getOffset())
                .setMaxResults(pageable.getPageSize())
                .getResultList();

        List<ClaimSummaryProjection> items = rawItems.stream()
                .map(row -> new ClaimSummaryProjection(
                        row.id(),
                        row.claimCode(),
                        row.fullName(),
                        row.documentType(),
                        decrypt(row.documentNumber()),
                        decrypt(row.email()),
                        row.goodType(),
                        row.claimedAmount(),
                        row.orderNumber(),
                        row.storeName(),
                        row.claimType(),
                        row.status(),
                        row.submittedAt(),
                        row.maxResponseDate(),
                        row.respondedAt()
                ))
                .toList();

        CriteriaQuery<Long> countQuery = cb.createQuery(Long.class);
        Root<ClaimRecordEntity> countRoot = countQuery.from(ClaimRecordEntity.class);
        List<Predicate> countPredicates = buildPredicates(cb, countRoot, status, claimType, fromInclusive, toExclusive, query);
        countQuery.select(cb.count(countRoot)).where(countPredicates.toArray(Predicate[]::new));
        long total = entityManager.createQuery(countQuery).getSingleResult();

        return new PageImpl<>(items, pageable, total);
    }

    @Override
    public SlaMetrics computeSlaMetrics(LocalDate today, LocalDate soonThresholdDate) {
        SpringDataClaimsBookRepository.SlaMetricsRow row = jpaRepository.computeSlaMetrics(today, soonThresholdDate);
        if (row == null) {
            return new SlaMetrics(0, 0, 0, 0, 0);
        }
        return new SlaMetrics(
                row.getPendingCount(),
                row.getInReviewCount(),
                row.getDueSoonCount(),
                row.getOverdueCount(),
                row.getRespondedCount()
        );
    }

    @Override
    public int streamForExport(
            ClaimStatus status,
            ClaimType claimType,
            Instant fromInclusive,
            Instant toExclusive,
            String query,
            int maxRows,
            Consumer<ClaimRecord> consumer
    ) {
        Specification<ClaimRecordEntity> spec = buildSpec(status, claimType, fromInclusive, toExclusive, query);
        int exported = 0;
        int page = 0;

        while (exported < maxRows) {
            int batchSize = Math.min(EXPORT_BATCH_SIZE, maxRows - exported);
            Pageable pageable = PageRequest.of(page, batchSize, Sort.by(Sort.Direction.DESC, "submittedAt"));
            Page<ClaimRecordEntity> chunk = jpaRepository.findAll(spec, pageable);
            if (chunk.isEmpty()) {
                break;
            }
            for (ClaimRecordEntity entity : chunk.getContent()) {
                consumer.accept(toDomain(entity));
                exported++;
            }
            entityManager.clear();
            if (!chunk.hasNext()) {
                break;
            }
            page++;
        }
        return exported;
    }

    private Specification<ClaimRecordEntity> buildSpec(
            ClaimStatus status,
            ClaimType claimType,
            Instant fromInclusive,
            Instant toExclusive,
            String query
    ) {
        return (root, cq, cb) -> cb.and(
                buildPredicates(cb, root, status, claimType, fromInclusive, toExclusive, query).toArray(Predicate[]::new)
        );
    }

    private List<Predicate> buildPredicates(
            CriteriaBuilder cb,
            Root<ClaimRecordEntity> root,
            ClaimStatus status,
            ClaimType claimType,
            Instant fromInclusive,
            Instant toExclusive,
            String query
    ) {
        List<Predicate> predicates = new ArrayList<>();
        if (status != null) {
            predicates.add(cb.equal(root.get("status"), status));
        }
        if (claimType != null) {
            predicates.add(cb.equal(root.get("claimType"), claimType));
        }
        if (fromInclusive != null) {
            predicates.add(cb.greaterThanOrEqualTo(root.get("submittedAt"), fromInclusive));
        }
        if (toExclusive != null) {
            predicates.add(cb.lessThan(root.get("submittedAt"), toExclusive));
        }
        if (query != null && !query.isBlank()) {
            String trimmed = query.trim();
            String pattern = "%" + trimmed.toLowerCase(Locale.ROOT) + "%";
            String docBlind = cryptoService != null ? cryptoService.blindIndex(trimmed.toUpperCase(Locale.ROOT)) : null;
            List<Predicate> orPredicates = new ArrayList<>();
            orPredicates.add(cb.like(cb.lower(root.get("claimCode")), pattern));
            orPredicates.add(cb.like(cb.lower(root.get("fullName")), pattern));
            orPredicates.add(cb.like(cb.lower(cb.coalesce(root.get("orderNumber"), "")), pattern));
            orPredicates.add(cb.like(cb.lower(cb.coalesce(root.get("storeName"), "")), pattern));
            if (docBlind != null) {
                orPredicates.add(cb.equal(root.get("documentNumberBlindIndex"), docBlind));
            } else {
                orPredicates.add(cb.like(cb.lower(root.get("documentNumber")), pattern));
            }
            predicates.add(cb.or(orPredicates.toArray(Predicate[]::new)));
        }
        return predicates;
    }

    private ClaimRecordEntity toEntity(ClaimRecord d) {
        String normalizedDoc = d.getDocumentNumber() != null ? d.getDocumentNumber().trim().toUpperCase(Locale.ROOT) : null;
        String docBlind = cryptoService != null && normalizedDoc != null ? cryptoService.blindIndex(normalizedDoc) : null;
        return new ClaimRecordEntity(
                d.getId(),
                d.getClaimCode(),
                d.getClientRequestId(),
                d.getFullName(),
                d.getDocumentType(),
                encrypt(d.getDocumentNumber()),
                docBlind,
                encrypt(d.getEmail()),
                encrypt(d.getPhone()),
                encrypt(d.getAddress()),
                d.getDepartment(),
                d.getProvince(),
                d.getDistrict(),
                d.isMinor(),
                encrypt(d.getParentName()),
                d.getGoodType(),
                d.getClaimedAmount(),
                d.getOrderNumber(),
                d.getStoreName(),
                d.getOrderId(),
                d.getStoreId(),
                d.getGoodDescription(),
                d.getClaimType(),
                d.getClaimDetail(),
                d.getConsumerRequest(),
                d.isTermsAccepted(),
                d.getStatus(),
                d.getSubmittedAt(),
                d.getMaxResponseDate(),
                d.getOfficialResponse(),
                d.getRespondedBy(),
                d.getRespondedByName(),
                d.getRespondedAt(),
                d.getUpdatedAt()
        );
    }

    private ClaimRecord toDomain(ClaimRecordEntity e) {
        return new ClaimRecord(
                e.getId(),
                e.getClaimCode(),
                e.getClientRequestId(),
                e.getFullName(),
                e.getDocumentType(),
                decrypt(e.getDocumentNumber()),
                decrypt(e.getEmail()),
                decrypt(e.getPhone()),
                decrypt(e.getAddress()),
                e.getDepartment(),
                e.getProvince(),
                e.getDistrict(),
                e.isMinor(),
                decrypt(e.getParentName()),
                e.getGoodType(),
                e.getClaimedAmount(),
                e.getOrderNumber(),
                e.getStoreName(),
                e.getOrderId(),
                e.getStoreId(),
                e.getGoodDescription(),
                e.getClaimType(),
                e.getClaimDetail(),
                e.getConsumerRequest(),
                e.isTermsAccepted(),
                e.getStatus(),
                e.getSubmittedAt(),
                e.getMaxResponseDate(),
                e.getOfficialResponse(),
                e.getRespondedBy(),
                e.getRespondedByName(),
                e.getRespondedAt(),
                e.getUpdatedAt()
        );
    }

    private String encrypt(String plainText) {
        if (cryptoService == null || plainText == null) {
            return plainText;
        }
        return cryptoService.encrypt(plainText);
    }

    private String decrypt(String cipherText) {
        if (cryptoService == null || cipherText == null) {
            return cipherText;
        }
        return cryptoService.decrypt(cipherText);
    }
}
