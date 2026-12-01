package com.jaldishop.backend.claimsbook.domain.model;

import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.enums.ConsumerDocumentType;
import com.jaldishop.backend.claimsbook.domain.enums.ContractedGoodType;
import com.jaldishop.backend.shared.exception.BusinessRuleException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public class ClaimRecord {

    private final UUID id;
    private final String claimCode;
    private final UUID clientRequestId;

    private final String fullName;
    private final ConsumerDocumentType documentType;
    private final String documentNumber;
    private final String email;
    private final String phone;
    private final String address;
    private final String department;
    private final String province;
    private final String district;
    private final boolean minor;
    private final String parentName;

    private final ContractedGoodType goodType;
    private final BigDecimal claimedAmount;
    private final String orderNumber;
    private final String storeName;
    private final UUID orderId;
    private final UUID storeId;
    private final String goodDescription;

    private final ClaimType claimType;
    private final String claimDetail;
    private final String consumerRequest;
    private final boolean termsAccepted;

    private ClaimStatus status;
    private final Instant submittedAt;
    private final LocalDate maxResponseDate;

    private String officialResponse;
    private UUID respondedBy;
    private String respondedByName;
    private Instant respondedAt;
    private Instant updatedAt;

    public ClaimRecord(
            UUID id,
            String claimCode,
            UUID clientRequestId,
            String fullName,
            ConsumerDocumentType documentType,
            String documentNumber,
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

    public void transitionStatus(ClaimStatus targetStatus, Instant now) {
        if (targetStatus == null) {
            throw new BusinessRuleException("CLAIMS_BOOK_INVALID_STATUS", "Estado destino requerido.");
        }
        if (this.status == ClaimStatus.CERRADO && targetStatus != ClaimStatus.CERRADO) {
            throw new BusinessRuleException("CLAIMS_BOOK_CLOSED", "Un reclamo cerrado no puede reabrirse.");
        }
        if (targetStatus == ClaimStatus.PENDIENTE && this.status != ClaimStatus.PENDIENTE) {
            throw new BusinessRuleException("CLAIMS_BOOK_INVALID_TRANSITION", "No se puede revertir a estado PENDIENTE.");
        }
        if ((targetStatus == ClaimStatus.RESPONDIDO || targetStatus == ClaimStatus.CERRADO)
                && (this.officialResponse == null || this.officialResponse.isBlank())) {
            throw new BusinessRuleException(
                    "CLAIMS_BOOK_RESPONSE_REQUIRED",
                    "Debe registrar una respuesta oficial antes de marcar el reclamo como respondido o cerrado."
            );
        }
        this.status = targetStatus;
        this.updatedAt = now;
    }

    public void recordOfficialResponse(
            String responseText,
            ClaimStatus targetStatus,
            UUID adminId,
            String adminName,
            Instant now
    ) {
        if (this.status == ClaimStatus.CERRADO) {
            throw new BusinessRuleException("CLAIMS_BOOK_CLOSED", "Este reclamo ya se encuentra cerrado.");
        }
        if (responseText == null || responseText.isBlank()) {
            throw new BusinessRuleException("CLAIMS_BOOK_RESPONSE_REQUIRED", "La respuesta oficial es obligatoria.");
        }
        ClaimStatus resolvedStatus = targetStatus == null ? ClaimStatus.RESPONDIDO : targetStatus;
        if (resolvedStatus != ClaimStatus.RESPONDIDO && resolvedStatus != ClaimStatus.CERRADO) {
            throw new BusinessRuleException(
                    "CLAIMS_BOOK_INVALID_STATUS",
                    "Al responder solo se permite el estado RESPONDIDO o CERRADO."
            );
        }
        this.officialResponse = responseText;
        this.respondedBy = adminId;
        this.respondedByName = adminName;
        this.respondedAt = now;
        this.status = resolvedStatus;
        this.updatedAt = now;
    }

    public UUID getId() { return id; }
    public String getClaimCode() { return claimCode; }
    public UUID getClientRequestId() { return clientRequestId; }
    public String getFullName() { return fullName; }
    public ConsumerDocumentType getDocumentType() { return documentType; }
    public String getDocumentNumber() { return documentNumber; }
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
