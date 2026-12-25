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
@Table(name = "stock_reservations")
public class StockReservation extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "warehouse_id", nullable = false)
    private Warehouse warehouse;

    @Enumerated(EnumType.STRING)
    @Column(name = "reference_type", nullable = false, length = 30)
    private StockReservationRefType referenceType;

    @Column(name = "reference_id", nullable = false)
    private Long referenceId;

    @Column(name = "reference_number", length = 50)
    private String referenceNumber;

    @Column(name = "reserved_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal reservedQty;

    @Builder.Default
    @Column(name = "fulfilled_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal fulfilledQty = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 20)
    private StockReservationStatus status = StockReservationStatus.ACTIVE;

    public BigDecimal getRemainingQty() {
        BigDecimal res = reservedQty != null ? reservedQty : BigDecimal.ZERO;
        BigDecimal ful = fulfilledQty != null ? fulfilledQty : BigDecimal.ZERO;
        BigDecimal rem = res.subtract(ful);
        return rem.compareTo(BigDecimal.ZERO) > 0 ? rem : BigDecimal.ZERO;
    }
}
