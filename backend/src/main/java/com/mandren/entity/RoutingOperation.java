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
@Table(name = "routing_operations")
public class RoutingOperation extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "routing_id", nullable = false)
    private Routing routing;

    @Column(name = "sequence_no", nullable = false)
    private int sequenceNo;

    @Column(name = "operation_name", nullable = false, length = 150)
    private String operationName;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "work_center_id", nullable = false)
    private WorkCenter workCenter;

    /** Standard minutes for the batch / order qty of 1 output unit (scaled on PO). */
    @Builder.Default
    @Column(name = "standard_minutes", nullable = false, precision = 12, scale = 2)
    private BigDecimal standardMinutes = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "ipqc_required", nullable = false)
    private boolean ipqcRequired = false;

    @Column(length = 500)
    private String notes;
}
