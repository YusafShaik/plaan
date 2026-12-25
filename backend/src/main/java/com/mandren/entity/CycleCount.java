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
    name = "cycle_counts",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_cycle_count_org_number", columnNames = {"organization_id", "count_number"})
    }
)
public class CycleCount extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "count_number", nullable = false, length = 50)
    private String countNumber;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "warehouse_id", nullable = false)
    private Warehouse warehouse;

    @Column(length = 50)
    private String zone;

    @Column(name = "abc_class", length = 10)
    private String abcClass;

    @Column(name = "count_date", nullable = false)
    private LocalDate countDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private CycleCountStatus status = CycleCountStatus.DRAFT;

    @Column(length = 1000)
    private String notes;

    @Column(name = "approved_by", length = 150)
    private String approvedBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "posted_adjustment_id")
    private StockAdjustment postedAdjustment;

    @OneToMany(mappedBy = "cycleCount", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    @Builder.Default
    private List<CycleCountItem> items = new ArrayList<>();

    public void addItem(CycleCountItem item) {
        items.add(item);
        item.setCycleCount(this);
    }

    @Version
    @Column(name = "version")
    private Long version;
}
