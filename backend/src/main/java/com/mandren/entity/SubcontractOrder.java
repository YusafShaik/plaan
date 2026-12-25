package com.mandren.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "subcontract_orders",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_subcontract_org_number", columnNames = {"organization_id", "job_number"})
    }
)
public class SubcontractOrder extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "job_number", nullable = false, length = 50)
    private String jobNumber;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "supplier_id", nullable = false)
    private Supplier supplier;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "issue_warehouse_id", nullable = false)
    private Warehouse issueWarehouse;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "receive_warehouse_id", nullable = false)
    private Warehouse receiveWarehouse;

    @Column(name = "job_date", nullable = false)
    private LocalDate jobDate;

    @Column(name = "expected_return_date")
    private LocalDate expectedReturnDate;

    @Column(length = 1000)
    private String notes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private SubcontractOrderStatus status = SubcontractOrderStatus.DRAFT;

    @Column(name = "issued_at")
    private LocalDateTime issuedAt;

    @Column(name = "received_at")
    private LocalDateTime receivedAt;

    @Builder.Default
    @Column(name = "service_charge_per_unit", nullable = false, precision = 15, scale = 2)
    private BigDecimal serviceChargePerUnit = BigDecimal.ZERO;

    @Column(name = "linked_purchase_order_id")
    private Long linkedPurchaseOrderId;

    @Column(name = "linked_purchase_invoice_id")
    private Long linkedPurchaseInvoiceId;

    @Column(name = "challan_number", length = 60)
    private String challanNumber;

    @Column(name = "challan_date")
    private LocalDate challanDate;

    @Column(name = "issued_lot_number", length = 60)
    private String issuedLotNumber;

    @Column(name = "issued_expiry_date")
    private LocalDate issuedExpiryDate;

    @OneToMany(mappedBy = "subcontractOrder", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<SubcontractReceipt> receipts = new ArrayList<>();

    @OneToMany(mappedBy = "subcontractOrder", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<SubcontractOrderMaterial> materials = new ArrayList<>();

    @OneToMany(mappedBy = "subcontractOrder", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<SubcontractOrderOutput> outputs = new ArrayList<>();

    @Version
    @Column(name = "version")
    private Long version;

    public void addMaterial(SubcontractOrderMaterial line) {
        materials.add(line);
        line.setSubcontractOrder(this);
    }

    public void addOutput(SubcontractOrderOutput line) {
        outputs.add(line);
        line.setSubcontractOrder(this);
    }

    public void clearLines() {
        materials.clear();
        outputs.clear();
    }
}
