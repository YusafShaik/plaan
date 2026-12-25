package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "warehouse_bins",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_warehouse_bin_wh_code", columnNames = {"warehouse_id", "bin_code"})
    }
)
public class WarehouseBin extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "warehouse_id", nullable = false)
    private Warehouse warehouse;

    @Column(length = 50)
    private String zone;

    @Column(length = 50)
    private String rack;

    @Column(name = "bin_code", nullable = false, length = 60)
    private String binCode;

    @Column(length = 255)
    private String description;

    @Column(name = "is_active", nullable = false)
    @Builder.Default
    private boolean active = true;
}
