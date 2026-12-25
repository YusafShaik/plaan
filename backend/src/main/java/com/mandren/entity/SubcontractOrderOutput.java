package com.mandren.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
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
@Table(name = "subcontract_order_outputs")
public class SubcontractOrderOutput extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subcontract_order_id", nullable = false)
    private SubcontractOrder subcontractOrder;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Column(name = "expected_quantity", nullable = false, precision = 12, scale = 3)
    private BigDecimal expectedQuantity;

    @Column(name = "received_quantity", precision = 12, scale = 3)
    private BigDecimal receivedQuantity;

    @Builder.Default
    @Column(name = "rejected_quantity", nullable = false, precision = 12, scale = 3)
    private BigDecimal rejectedQuantity = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "scrap_quantity", nullable = false, precision = 12, scale = 3)
    private BigDecimal scrapQuantity = BigDecimal.ZERO;

    @Column(name = "unit_of_measure", nullable = false, length = 30)
    private String unitOfMeasure;
}
