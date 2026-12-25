package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "engineering_change_orders",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_ecos_org_number", columnNames = {"organization_id", "eco_number"})
    }
)
public class EngineeringChangeOrder extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "eco_number", nullable = false, length = 50)
    private String ecoNumber;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "from_bom_id")
    private Bom fromBom;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "to_bom_id", nullable = false)
    private Bom toBom;

    @Column(nullable = false, length = 255)
    private String reason;

    @Column(name = "change_summary", columnDefinition = "text")
    private String changeSummary;

    @Column(name = "impact_notes", columnDefinition = "text")
    private String impactNotes;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 20)
    private EcoStatus status = EcoStatus.DRAFT;

    @Column(name = "effective_date")
    private LocalDate effectiveDate;

    @Column(name = "approved_by", length = 255)
    private String approvedBy;

    @Column(name = "approved_at")
    private LocalDateTime approvedAt;

    @Column(name = "implemented_by", length = 255)
    private String implementedBy;

    @Column(name = "implemented_at")
    private LocalDateTime implementedAt;

    @Column(name = "rejected_reason", length = 500)
    private String rejectedReason;
}
