package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "non_conformance_reports",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_ncr_org_number", columnNames = {"organization_id", "ncr_number"})
    }
)
public class NonConformanceReport extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "ncr_number", nullable = false, length = 50)
    private String ncrNumber;

    @Enumerated(EnumType.STRING)
    @Column(name = "source_type", nullable = false, length = 20)
    private NcrSourceType sourceType;

    @Column(name = "source_id")
    private Long sourceId;

    @Column(name = "source_ref_number", length = 60)
    private String sourceRefNumber;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Column(name = "lot_number", length = 60)
    private String lotNumber;

    @Builder.Default
    @Column(name = "defect_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal defectQty = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 20)
    private NcrSeverity severity = NcrSeverity.MAJOR;

    @Column(name = "defect_description", columnDefinition = "text")
    private String defectDescription;

    @Column(name = "root_cause", columnDefinition = "text")
    private String rootCause;

    @Column(name = "corrective_action", columnDefinition = "text")
    private String correctiveAction;

    @Column(name = "preventive_action", columnDefinition = "text")
    private String preventiveAction;

    @Column(name = "owner_id")
    private Long ownerId;

    @Column(name = "owner_name", length = 150)
    private String ownerName;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 30)
    private NcrStatus status = NcrStatus.OPEN;

    @Column(name = "closed_at")
    private LocalDateTime closedAt;

    @Column(name = "closed_by", length = 150)
    private String closedBy;
}
