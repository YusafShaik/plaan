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
@Table(
    name = "in_process_inspections",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_ipqc_org_number", columnNames = {"organization_id", "inspection_number"})
    }
)
public class InProcessInspection extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "inspection_number", nullable = false, length = 50)
    private String inspectionNumber;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "production_order_id", nullable = false)
    private ProductionOrder productionOrder;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "operation_id", nullable = false)
    private ProductionOrderOperation operation;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Column(name = "inspection_date", nullable = false)
    private LocalDate inspectionDate;

    @Builder.Default
    @Column(name = "sample_size", nullable = false, precision = 12, scale = 3)
    private BigDecimal sampleSize = BigDecimal.ONE;

    @Builder.Default
    @Column(name = "inspected_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal inspectedQty = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "passed_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal passedQty = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "failed_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal failedQty = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "rework_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal reworkQty = BigDecimal.ZERO;

    @Column(name = "checkpoint_parameters", columnDefinition = "text")
    private String checkpointParameters;

    @Column(name = "measured_values", columnDefinition = "text")
    private String measuredValues;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 20)
    private IpqcDisposition disposition = IpqcDisposition.PENDING;

    @Column(name = "inspector_name", length = 150)
    private String inspectorName;

    @Column(length = 1000)
    private String notes;
}
