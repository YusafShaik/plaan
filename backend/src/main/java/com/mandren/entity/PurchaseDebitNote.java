package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "purchase_debit_notes",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_pdn_org_number", columnNames = {"organization_id", "debit_note_number"})
    }
)
public class PurchaseDebitNote extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "debit_note_number", nullable = false, length = 50)
    private String debitNoteNumber;

    @Column(name = "debit_note_date", nullable = false)
    private LocalDate debitNoteDate;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "supplier_id", nullable = false)
    private Supplier supplier;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "purchase_invoice_id")
    private PurchaseInvoice purchaseInvoice;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "goods_receipt_id")
    private GoodsReceipt goodsReceipt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "incoming_inspection_id")
    private IncomingInspection incomingInspection;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "warehouse_id")
    private Warehouse warehouse;

    @Column(nullable = false, length = 255)
    private String reason;

    @Column(length = 1000)
    private String notes;

    @Builder.Default
    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal subtotal = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "tax_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal taxAmount = BigDecimal.ZERO;

    @Embedded
    @Builder.Default
    private GstHeaderTotals gstTotals = GstHeaderTotals.zero();

    @Builder.Default
    @Column(name = "total_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal totalAmount = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 20)
    private PurchaseDebitNoteStatus status = PurchaseDebitNoteStatus.POSTED;

    @Builder.Default
    @OneToMany(mappedBy = "debitNote", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PurchaseDebitNoteItem> items = new ArrayList<>();

    public void addItem(PurchaseDebitNoteItem item) {
        items.add(item);
        item.setDebitNote(this);
    }
}
