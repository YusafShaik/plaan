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
    name = "engineering_projects",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_eto_proj_org_code", columnNames = {"organization_id", "project_code"})
    }
)
public class EngineeringProject extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "project_code", nullable = false, length = 50)
    private String projectCode;

    @Column(name = "project_name", nullable = false, length = 200)
    private String projectName;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @Builder.Default
    @Column(name = "contract_value", nullable = false, precision = 15, scale = 2)
    private BigDecimal contractValue = BigDecimal.ZERO;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "target_end_date")
    private LocalDate targetEndDate;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 30)
    private EngineeringProjectStatus status = EngineeringProjectStatus.ACTIVE;

    @Column(name = "manager_name", length = 150)
    private String managerName;

    @Column(length = 1000)
    private String notes;

    @OneToMany(mappedBy = "project", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sortOrder ASC, id ASC")
    @Builder.Default
    private List<WbsTask> wbsTasks = new ArrayList<>();

    @OneToMany(mappedBy = "project", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sequenceNo ASC, id ASC")
    @Builder.Default
    private List<ProjectBillingMilestone> milestones = new ArrayList<>();

    @Version
    @Column(name = "version")
    private Long version;
}
