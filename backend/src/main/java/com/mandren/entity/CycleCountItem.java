package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "cycle_count_items")
public class CycleCountItem extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cycle_count_id", nullable = false)
    private CycleCount cycleCount;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "bin_id")
    private WarehouseBin bin;

    @Column(name = "abc_class", nullable = false, length = 5)
    @Builder.Default
    private String abcClass = "C";

    @Column(name = "system_qty", nullable = false, precision = 12, scale = 3)
    @Builder.Default
    private BigDecimal systemQty = BigDecimal.ZERO;

    @Column(name = "counted_qty", precision = 12, scale = 3)
    private BigDecimal countedQty;

    @Column(name = "variance_qty", nullable = false, precision = 12, scale = 3)
    @Builder.Default
    private BigDecimal varianceQty = BigDecimal.ZERO;

    @Column(name = "unit_of_measure", nullable = false, length = 30)
    private String unitOfMeasure;

    @Column(name = "unit_cost_snapshot", nullable = false, precision = 14, scale = 4)
    @Builder.Default
    private BigDecimal unitCostSnapshot = BigDecimal.ZERO;

    @Column(length = 255)
    private String notes;
}
