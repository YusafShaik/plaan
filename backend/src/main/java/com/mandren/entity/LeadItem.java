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
@Table(name = "lead_items")
public class LeadItem extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lead_id", nullable = false)
    private Lead lead;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "item_id")
    private Item item;

    @Column(name = "item_description", nullable = false, length = 250)
    private String itemDescription;

    @Column(name = "estimated_quantity", nullable = false, precision = 12, scale = 3)
    private BigDecimal estimatedQuantity;

    @Column(name = "target_unit_price", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal targetUnitPrice = BigDecimal.ZERO;
}
