package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "supplier_quote_items")
public class SupplierQuoteItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "quote_id", nullable = false)
    private SupplierQuote quote;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Column(name = "requisition_item_id")
    private Long requisitionItemId;

    @Column(nullable = false, precision = 15, scale = 3)
    private BigDecimal quantity;

    @Column(name = "unit_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal unitPrice;

    @Builder.Default
    @Column(name = "gst_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal gstPercent = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "freight_or_other_charges", nullable = false, precision = 15, scale = 2)
    private BigDecimal freightOrOtherCharges = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "line_subtotal", nullable = false, precision = 15, scale = 2)
    private BigDecimal lineSubtotal = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "line_tax_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal lineTaxAmount = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "landed_total", nullable = false, precision = 15, scale = 2)
    private BigDecimal landedTotal = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "lead_time_days", nullable = false)
    private Integer leadTimeDays = 0;

    @Column(length = 500)
    private String remarks;

    @Builder.Default
    @Column(nullable = false)
    private boolean awarded = false;

    @Column(name = "purchase_order_id")
    private Long purchaseOrderId;
}
