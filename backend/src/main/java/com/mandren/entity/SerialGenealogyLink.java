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
@Table(name = "serial_genealogy_links")
public class SerialGenealogyLink extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "production_order_id", nullable = false)
    private ProductionOrder productionOrder;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "parent_fg_serial_id", nullable = false)
    private StockSerial parentFgSerial;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "component_item_id", nullable = false)
    private Item componentItem;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "component_serial_id")
    private StockSerial componentSerial;

    @Column(name = "component_lot_code", length = 60)
    private String componentLotCode;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "source_grn_id")
    private GoodsReceipt sourceGrn;

    @Builder.Default
    @Column(name = "quantity_used", nullable = false, precision = 15, scale = 4)
    private BigDecimal quantityUsed = BigDecimal.ONE;
}
