package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "subcontract_receipt_items")
public class SubcontractReceiptItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "receipt_id", nullable = false)
    private SubcontractReceipt receipt;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "output_line_id", nullable = false)
    private SubcontractOrderOutput outputLine;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Column(name = "received_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal receivedQty;

    @Builder.Default
    @Column(name = "rejected_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal rejectedQty = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "scrap_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal scrapQty = BigDecimal.ZERO;

    @Column(name = "lot_number", length = 60)
    private String lotNumber;

    @Column(name = "expiry_date")
    private LocalDate expiryDate;
}
