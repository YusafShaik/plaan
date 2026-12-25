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
    name = "sales_invoices",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_si_org_invoice_number", columnNames = {"organization_id", "invoice_number"})
    }
)
public class SalesInvoice extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "invoice_number", nullable = false, length = 50)
    private String invoiceNumber;

    @Column(name = "invoice_date", nullable = false)
    private LocalDate invoiceDate;

    @Column(name = "payment_due_date")
    private LocalDate paymentDueDate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "dispatch_order_id")
    private DispatchOrder dispatchOrder;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sales_order_id")
    private SalesOrder salesOrder;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @Column(name = "billing_address", length = 500)
    private String billingAddress;

    @Column(name = "shipping_address", length = 500)
    private String shippingAddress;

    @Column(name = "subtotal", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal subtotal = BigDecimal.ZERO;

    @Column(name = "tax_amount", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal taxAmount = BigDecimal.ZERO;

    @Embedded
    @Builder.Default
    private GstHeaderTotals gstTotals = GstHeaderTotals.zero();

    @Column(name = "total_amount", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal totalAmount = BigDecimal.ZERO;

    @Column(name = "received_amount", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal receivedAmount = BigDecimal.ZERO;

    /** Nullable so Hibernate can add the column on existing DBs; treat null as zero. */
    @Column(name = "credited_amount", precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal creditedAmount = BigDecimal.ZERO;

    @Column(name = "outstanding_amount", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal outstandingAmount = BigDecimal.ZERO;

    @Column(length = 1000)
    private String notes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private SalesInvoiceStatus status = SalesInvoiceStatus.DRAFT;

    @Column(name = "project_id")
    private Long projectId;

    @Column(name = "wbs_task_id")
    private Long wbsTaskId;

    @Column(name = "irn", length = 64)
    private String irn;

    @Column(name = "ack_number", length = 64)
    private String ackNumber;

    @Column(name = "ack_date")
    private java.time.LocalDateTime ackDate;

    @Column(name = "signed_qr_code", columnDefinition = "TEXT")
    private String signedQrCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "einvoice_status", nullable = false, length = 30)
    @Builder.Default
    private EinvoiceStatus einvoiceStatus = EinvoiceStatus.NONE;

    @Column(name = "einvoice_cancelled_at")
    private java.time.LocalDateTime einvoiceCancelledAt;

    @Column(name = "einvoice_cancel_reason", length = 255)
    private String einvoiceCancelReason;

    @Version
    @Column(name = "version")
    private Long version;

    @OneToMany(mappedBy = "salesInvoice", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<SalesInvoiceItem> items = new ArrayList<>();

    public void addItem(SalesInvoiceItem item) {
        items.add(item);
        item.setSalesInvoice(this);
    }

    public void clearItems() {
        items.clear();
    }
}
