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
    name = "sales_credit_notes",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_scn_org_credit_note_number", columnNames = {"organization_id", "credit_note_number"})
    }
)
public class SalesCreditNote extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "credit_note_number", nullable = false, length = 50)
    private String creditNoteNumber;

    @Column(name = "credit_note_date", nullable = false)
    private LocalDate creditNoteDate;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sales_invoice_id", nullable = false)
    private SalesInvoice salesInvoice;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @Column(name = "subtotal", nullable = false, precision = 15, scale = 2, columnDefinition = "numeric(15,2) default 0.00")
    @Builder.Default
    private BigDecimal subtotal = BigDecimal.ZERO;

    @Column(name = "tax_amount", nullable = false, precision = 15, scale = 2, columnDefinition = "numeric(15,2) default 0.00")
    @Builder.Default
    private BigDecimal taxAmount = BigDecimal.ZERO;

    @Embedded
    @Builder.Default
    private GstHeaderTotals gstTotals = GstHeaderTotals.zero();

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(length = 1000)
    private String notes;

    @Column(name = "reason", length = 200)
    private String reason;

    /** Default false; nullable-friendly for ddl-auto on existing tables. */
    @Column(name = "receive_stock")
    @Builder.Default
    private Boolean receiveStock = false;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "warehouse_id")
    private Warehouse warehouse;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private SalesCreditNoteStatus status = SalesCreditNoteStatus.DRAFT;

    @Version
    @Column(name = "version")
    private Long version;

    @OneToMany(mappedBy = "salesCreditNote", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<SalesCreditNoteItem> items = new ArrayList<>();

    public void addItem(SalesCreditNoteItem item) {
        items.add(item);
        item.setSalesCreditNote(this);
    }

    public void clearItems() {
        items.clear();
    }
}
