package com.jaldishop.backend.claimsbook.infrastructure.persistence.entity;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ConsumerDocumentType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "claims_book")
public class ClaimRecordEntity {

    @Id
    private UUID id;

    @Column(name = "claim_code", nullable = false, length = 30, unique = true)
    private String claimCode;

    @Column(name = "client_request_id")
    private UUID clientRequestId;

    @Column(name = "full_name", nullable = false, length = 200)
    private String fullName;

    @Enumerated(EnumType.STRING)
    @Column(name = "document_type", nullable = false, length = 20)
    private ConsumerDocumentType documentType;

    @Column(name = "document_number", nullable = false, length = 255)
    private String documentNumber;

    @Column(name = "document_number_blind_index", length = 64)
    private String documentNumberBlindIndex;

    @Column(name = "email", nullable = false, length = 512)
    private String email;

    @Column(name = "phone", nullable = false, length = 255)
    private String phone;

    @Column(name = "address", nullable = false, length = 600)
    private String address;

    @Column(name = "department", nullable = false, length = 100)
    private String department;

    @Column(name = "province", nullable = false, length = 100)
    private String province;

    @Column(name = "district", nullable = false, length = 100)
    private String district;

    @Column(name = "is_minor", nullable = false)
    private boolean minor;

    @Column(name = "parent_name", length = 512)
    private String parentName;

    @Enumerated(EnumType.STRING)
    @Column(name = "good_type", nullable = false, length = 20)
    private ContractedGoodType goodType;

    @Column(name = "claimed_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal claimedAmount;

    @Column(name = "order_number", length = 50)
    private String orderNumber;

    @Column(name = "store_name", length = 150)
    private String storeName;

    @Column(name = "order_id")
    private UUID orderId;

    @Column(name = "store_id")
    private UUID storeId;

    @Column(name = "good_description", nullable = false, length = 500)
    private String goodDescription;

    @Enumerated(EnumType.STRING)
    @Column(name = "claim_type", nullable = false, length = 20)
    private ClaimType claimType;

    @Column(name = "claim_detail", nullable = false, columnDefinition = "TEXT")
    private String claimDetail;

    @Column(name = "consumer_request", nullable = false, columnDefinition = "TEXT")
    private String consumerRequest;

    @Column(name = "terms_accepted", nullable = false)
    private boolean termsAccepted;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ClaimStatus status;

    @Column(name = "submitted_at", nullable = false)
    private Instant submittedAt;

    @Column(name = "max_response_date", nullable = false)
    private LocalDate maxResponseDate;

    @Column(name = "official_response", columnDefinition = "TEXT")
    private String officialResponse;

    @Column(name = "responded_by")
    private UUID respondedBy;

    @Column(name = "responded_by_name", length = 200)
    private String respondedByName;

    @Column(name = "responded_at")
    private Instant respondedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected ClaimRecordEntity() {
    }

    public ClaimRecordEntity(
            UUID id,
            String claimCode,
            UUID clientRequestId,
            String fullName,
            ConsumerDocumentType documentType,
            String documentNumber,
            String documentNumberBlindIndex,
            String email,
            String phone,
            String address,
            String department,
            String province,
            String district,
            boolean minor,
            String parentName,
            ContractedGoodType goodType,
            BigDecimal claimedAmount,
            String orderNumber,
            String storeName,
            UUID orderId,
            UUID storeId,
            String goodDescription,
            ClaimType claimType,
            String claimDetail,
            String consumerRequest,
            boolean termsAccepted,
            ClaimStatus status,
            Instant submittedAt,
            LocalDate maxResponseDate,
            String officialResponse,
            UUID respondedBy,
            String respondedByName,
            Instant respondedAt,
            Instant updatedAt
    ) {
        this.id = id;
        this.claimCode = claimCode;
        this.clientRequestId = clientRequestId;
        this.fullName = fullName;
        this.documentType = documentType;
        this.documentNumber = documentNumber;
        this.documentNumberBlindIndex = documentNumberBlindIndex;
        this.email = email;
        this.phone = phone;
        this.address = address;
        this.department = department;
        this.province = province;
        this.district = district;
        this.minor = minor;
        this.parentName = parentName;
        this.goodType = goodType;
        this.claimedAmount = claimedAmount;
        this.orderNumber = orderNumber;
        this.storeName = storeName;
        this.orderId = orderId;
        this.storeId = storeId;
        this.goodDescription = goodDescription;
        this.claimType = claimType;
        this.claimDetail = claimDetail;
        this.consumerRequest = consumerRequest;
        this.termsAccepted = termsAccepted;
        this.status = status;
        this.submittedAt = submittedAt;
        this.maxResponseDate = maxResponseDate;
        this.officialResponse = officialResponse;
        this.respondedBy = respondedBy;
        this.respondedByName = respondedByName;
        this.respondedAt = respondedAt;
        this.updatedAt = updatedAt;
    }

    public UUID getId() { return id; }
    public String getClaimCode() { return claimCode; }
    public UUID getClientRequestId() { return clientRequestId; }
    public String getFullName() { return fullName; }
    public ConsumerDocumentType getDocumentType() { return documentType; }
    public String getDocumentNumber() { return documentNumber; }
    public String getDocumentNumberBlindIndex() { return documentNumberBlindIndex; }
    public String getEmail() { return email; }
    public String getPhone() { return phone; }
    public String getAddress() { return address; }
    public String getDepartment() { return department; }
    public String getProvince() { return province; }
    public String getDistrict() { return district; }
    public boolean isMinor() { return minor; }
    public String getParentName() { return parentName; }
    public ContractedGoodType getGoodType() { return goodType; }
    public BigDecimal getClaimedAmount() { return claimedAmount; }
    public String getOrderNumber() { return orderNumber; }
    public String getStoreName() { return storeName; }
    public UUID getOrderId() { return orderId; }
    public UUID getStoreId() { return storeId; }
    public String getGoodDescription() { return goodDescription; }
    public ClaimType getClaimType() { return claimType; }
    public String getClaimDetail() { return claimDetail; }
    public String getConsumerRequest() { return consumerRequest; }
    public boolean isTermsAccepted() { return termsAccepted; }
    public ClaimStatus getStatus() { return status; }
    public Instant getSubmittedAt() { return submittedAt; }
    public LocalDate getMaxResponseDate() { return maxResponseDate; }
    public String getOfficialResponse() { return officialResponse; }
    public UUID getRespondedBy() { return respondedBy; }
    public String getRespondedByName() { return respondedByName; }
    public Instant getRespondedAt() { return respondedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
