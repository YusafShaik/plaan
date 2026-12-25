package com.mandren.entity;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

/** Shared line-level HSN, discount, and GST tax breakdown persisted on order/invoice/credit-note lines. */
@Getter
@Setter
@MappedSuperclass
public abstract class TaxableLineEntity extends BaseEntity {

    @Column(name = "hsn_code", length = 16)
    private String hsnCode;

    @Column(name = "gst_percent", nullable = false, precision = 5, scale = 2, columnDefinition = "numeric(5,2) default 0.00")
    private BigDecimal gstPercent = BigDecimal.ZERO;

    @Column(name = "discount_percent", nullable = false, precision = 5, scale = 2, columnDefinition = "numeric(5,2) default 0.00")
    private BigDecimal discountPercent = BigDecimal.ZERO;

    @Column(name = "discount_amount", nullable = false, precision = 15, scale = 2, columnDefinition = "numeric(15,2) default 0.00")
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "taxable_amount", nullable = false, precision = 15, scale = 2, columnDefinition = "numeric(15,2) default 0.00")
    private BigDecimal taxableAmount = BigDecimal.ZERO;

    @Column(name = "cgst_amount", nullable = false, precision = 15, scale = 2, columnDefinition = "numeric(15,2) default 0.00")
    private BigDecimal cgstAmount = BigDecimal.ZERO;

    @Column(name = "sgst_amount", nullable = false, precision = 15, scale = 2, columnDefinition = "numeric(15,2) default 0.00")
    private BigDecimal sgstAmount = BigDecimal.ZERO;

    @Column(name = "igst_amount", nullable = false, precision = 15, scale = 2, columnDefinition = "numeric(15,2) default 0.00")
    private BigDecimal igstAmount = BigDecimal.ZERO;

    @Column(name = "line_total", nullable = false, precision = 15, scale = 2, columnDefinition = "numeric(15,2) default 0.00")
    private BigDecimal lineTotal = BigDecimal.ZERO;

    public BigDecimal getTotalTaxAmount() {
        BigDecimal c = cgstAmount != null ? cgstAmount : BigDecimal.ZERO;
        BigDecimal s = sgstAmount != null ? sgstAmount : BigDecimal.ZERO;
        BigDecimal i = igstAmount != null ? igstAmount : BigDecimal.ZERO;
        return c.add(s).add(i);
    }
}
