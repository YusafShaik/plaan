package com.mandren.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "work_centers",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_work_centers_org_code", columnNames = {"organization_id", "code"})
    }
)
public class WorkCenter extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(nullable = false, length = 50)
    private String code;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(length = 500)
    private String description;

    @Builder.Default
    @Column(name = "hourly_rate", nullable = false, precision = 12, scale = 2)
    private BigDecimal hourlyRate = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "overhead_rate_per_hour", nullable = false, precision = 12, scale = 2)
    private BigDecimal overheadRatePerHour = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "shifts_per_day", nullable = false)
    private Integer shiftsPerDay = 1;

    @Builder.Default
    @Column(name = "hours_per_shift", nullable = false, precision = 5, scale = 2)
    private BigDecimal hoursPerShift = new BigDecimal("8.00");

    @Builder.Default
    @Column(name = "efficiency_percent", nullable = false, precision = 6, scale = 2)
    private BigDecimal efficiencyPercent = new BigDecimal("100.00");

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "equipment_id")
    private Equipment equipment;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;
}
