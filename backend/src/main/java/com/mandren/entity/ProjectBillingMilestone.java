package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "project_billing_milestones")
public class ProjectBillingMilestone extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private EngineeringProject project;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "wbs_task_id")
    private WbsTask wbsTask;

    @Builder.Default
    @Column(name = "sequence_no", nullable = false)
    private Integer sequenceNo = 1;

    @Column(nullable = false, length = 200)
    private String title;

    @Builder.Default
    @Column(name = "billing_percent", nullable = false, precision = 6, scale = 2)
    private BigDecimal billingPercent = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "billing_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal billingAmount = BigDecimal.ZERO;

    @Column(name = "gst_percent", precision = 5, scale = 2)
    private BigDecimal gstPercent;

    @Builder.Default
    @Column(name = "sac_code", length = 20)
    private String sacCode = "998314";

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 30)
    private ProjectMilestoneStatus status = ProjectMilestoneStatus.PLANNED;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sales_invoice_id")
    private SalesInvoice salesInvoice;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;
}
