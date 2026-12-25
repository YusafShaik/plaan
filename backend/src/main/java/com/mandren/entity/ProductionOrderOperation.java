package com.mandren.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "production_order_operations")
public class ProductionOrderOperation extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "production_order_id", nullable = false)
    private ProductionOrder productionOrder;

    @Column(name = "sequence_no", nullable = false)
    private int sequenceNo;

    @Column(name = "operation_name", nullable = false, length = 150)
    private String operationName;

    @Column(name = "work_center_code", length = 50)
    private String workCenterCode;

    @Column(name = "work_center_name", length = 150)
    private String workCenterName;

    @Builder.Default
    @Column(name = "standard_minutes", nullable = false, precision = 12, scale = 2)
    private BigDecimal standardMinutes = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 20)
    private ProductionOrderOperationStatus status = ProductionOrderOperationStatus.PENDING;

    @Builder.Default
    @Column(name = "enforce_sequence", nullable = false)
    private boolean enforceSequence = false;

    @Builder.Default
    @Column(name = "ipqc_required", nullable = false)
    private boolean ipqcRequired = false;

    @Column(name = "started_at")
    private LocalDateTime startedAt;

    @Column(name = "paused_at")
    private LocalDateTime pausedAt;

    @Builder.Default
    @Column(name = "accumulated_minutes", nullable = false, precision = 12, scale = 2)
    private BigDecimal accumulatedMinutes = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "setup_minutes", nullable = false, precision = 12, scale = 2)
    private BigDecimal setupMinutes = BigDecimal.ZERO;

    @Column(name = "actual_minutes", precision = 12, scale = 2)
    private BigDecimal actualMinutes;

    @Builder.Default
    @Column(name = "scrap_qty", nullable = false, precision = 15, scale = 4)
    private BigDecimal scrapQty = BigDecimal.ZERO;

    @Column(name = "operator_id")
    private Long operatorId;

    @Column(name = "operator_name", length = 150)
    private String operatorName;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(name = "completed_by", length = 120)
    private String completedBy;

    @Column(name = "scheduled_start_at")
    private LocalDateTime scheduledStartAt;

    @Column(name = "scheduled_end_at")
    private LocalDateTime scheduledEndAt;
}
