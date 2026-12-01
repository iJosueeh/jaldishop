package com.jaldishop.backend.billing.infrastructure.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "fee_policies")
public class FeePolicyEntity {

    @Id
    @Column(name = "id", nullable = false, length = 50)
    private String id;

    @Column(name = "name", nullable = false, length = 120)
    private String name;

    @Column(name = "store_id")
    private UUID storeId;

    @Column(name = "merchant_take_rate_pct", nullable = false, precision = 5, scale = 4)
    private BigDecimal merchantTakeRatePct;

    @Column(name = "merchant_cash_take_rate_pct", nullable = false, precision = 5, scale = 4)
    private BigDecimal merchantCashTakeRatePct;

    @Column(name = "customer_service_fee_fixed", nullable = false, precision = 10, scale = 2)
    private BigDecimal customerServiceFeeFixed;

    @Column(name = "customer_service_fee_threshold_waive", nullable = false, precision = 10, scale = 2)
    private BigDecimal customerServiceFeeThresholdWaive;

    @Column(name = "igv_rate", nullable = false, precision = 5, scale = 4)
    private BigDecimal igvRate;

    @Column(name = "is_active", nullable = false)
    private boolean isActive;

    @Column(name = "valid_from")
    private Instant validFrom;

    @Column(name = "valid_to")
    private Instant validTo;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public FeePolicyEntity() {
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public UUID getStoreId() { return storeId; }
    public void setStoreId(UUID storeId) { this.storeId = storeId; }
    public BigDecimal getMerchantTakeRatePct() { return merchantTakeRatePct; }
    public void setMerchantTakeRatePct(BigDecimal merchantTakeRatePct) { this.merchantTakeRatePct = merchantTakeRatePct; }
    public BigDecimal getMerchantCashTakeRatePct() { return merchantCashTakeRatePct; }
    public void setMerchantCashTakeRatePct(BigDecimal merchantCashTakeRatePct) { this.merchantCashTakeRatePct = merchantCashTakeRatePct; }
    public BigDecimal getCustomerServiceFeeFixed() { return customerServiceFeeFixed; }
    public void setCustomerServiceFeeFixed(BigDecimal customerServiceFeeFixed) { this.customerServiceFeeFixed = customerServiceFeeFixed; }
    public BigDecimal getCustomerServiceFeeThresholdWaive() { return customerServiceFeeThresholdWaive; }
    public void setCustomerServiceFeeThresholdWaive(BigDecimal customerServiceFeeThresholdWaive) { this.customerServiceFeeThresholdWaive = customerServiceFeeThresholdWaive; }
    public BigDecimal getIgvRate() { return igvRate; }
    public void setIgvRate(BigDecimal igvRate) { this.igvRate = igvRate; }
    public boolean isActive() { return isActive; }
    public void setActive(boolean active) { isActive = active; }
    public Instant getValidFrom() { return validFrom; }
    public void setValidFrom(Instant validFrom) { this.validFrom = validFrom; }
    public Instant getValidTo() { return validTo; }
    public void setValidTo(Instant validTo) { this.validTo = validTo; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
