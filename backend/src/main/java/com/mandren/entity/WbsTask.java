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
@Table(name = "wbs_tasks")
public class WbsTask extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private EngineeringProject project;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_task_id")
    private WbsTask parentTask;

    @Column(name = "wbs_code", nullable = false, length = 40)
    private String wbsCode;

    @Column(nullable = false, length = 200)
    private String title;

    @Builder.Default
    @Column(name = "budgeted_cost", nullable = false, precision = 15, scale = 2)
    private BigDecimal budgetedCost = BigDecimal.ZERO;

    @Column(name = "planned_start_date")
    private LocalDate plannedStartDate;

    @Column(name = "planned_end_date")
    private LocalDate plannedEndDate;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 30)
    private WbsTaskStatus status = WbsTaskStatus.PENDING;

    @Builder.Default
    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;
}
