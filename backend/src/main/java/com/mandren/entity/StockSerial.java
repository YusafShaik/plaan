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
    name = "stock_serials",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_serial_org_item_num", columnNames = {"organization_id", "item_id", "serial_number"})
    }
)
public class StockSerial extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Column(name = "serial_number", nullable = false, length = 100)
    private String serialNumber;

    @Column(name = "lot_code", length = 60)
    private String lotCode;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "warehouse_id")
    private Warehouse warehouse;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private StockSerialStatus status = StockSerialStatus.IN_STOCK;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "source_grn_id")
    private GoodsReceipt sourceGrn;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "source_mo_id")
    private ProductionOrder sourceMo;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "consumed_mo_id")
    private ProductionOrder consumedMo;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "dispatch_id")
    private DispatchOrder dispatch;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id")
    private Customer customer;

    @Column(length = 500)
    private String notes;
}
