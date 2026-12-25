package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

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
    name = "supplier_rfqs",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_rfq_org_number", columnNames = {"organization_id", "rfq_number"})
    }
)
public class SupplierRfq extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "rfq_number", nullable = false, length = 50)
    private String rfqNumber;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "requisition_id", nullable = false)
    private PurchaseRequisition requisition;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(name = "issue_date", nullable = false)
    private LocalDate issueDate;

    @Column(name = "response_deadline")
    private LocalDate responseDeadline;

    @Column(length = 1000)
    private String notes;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 20)
    private SupplierRfqStatus status = SupplierRfqStatus.OPEN;

    @Builder.Default
    @OneToMany(mappedBy = "rfq", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<SupplierRfqVendor> vendors = new ArrayList<>();

    @Builder.Default
    @OneToMany(mappedBy = "rfq", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<SupplierQuote> quotes = new ArrayList<>();
}
