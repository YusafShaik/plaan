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
    name = "purchase_requisitions",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_pr_org_number", columnNames = {"organization_id", "pr_number"})
    }
)
public class PurchaseRequisition extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "pr_number", nullable = false, length = 50)
    private String prNumber;

    @Column(name = "requested_by", nullable = false, length = 255)
    private String requestedBy;

    @Column(length = 120)
    private String department;

    @Column(name = "required_by_date")
    private LocalDate requiredByDate;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "receiving_warehouse_id", nullable = false)
    private Warehouse receivingWarehouse;

    @Column(length = 1000)
    private String notes;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 30)
    private PurchaseRequisitionStatus status = PurchaseRequisitionStatus.DRAFT;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(name = "approval_state", nullable = false, length = 30)
    private ApprovalState approvalState = ApprovalState.NOT_REQUIRED;

    @Builder.Default
    @Column(name = "estimated_total", nullable = false, precision = 15, scale = 2)
    private BigDecimal estimatedTotal = BigDecimal.ZERO;

    @Builder.Default
    @OneToMany(mappedBy = "requisition", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PurchaseRequisitionItem> items = new ArrayList<>();

    public void addItem(PurchaseRequisitionItem item) {
        items.add(item);
        item.setRequisition(this);
    }
}
