package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "mrp_suggestions")
public class MrpSuggestion extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "mrp_run_id", nullable = false)
    private MrpRun mrpRun;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Enumerated(EnumType.STRING)
    @Column(name = "suggestion_type", nullable = false, length = 30)
    private MrpSuggestionType suggestionType;

    @Builder.Default
    @Column(name = "gross_req_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal grossReqQty = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "on_hand_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal onHandQty = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "reserved_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal reservedQty = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "on_order_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal onOrderQty = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "safety_stock_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal safetyStockQty = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "net_shortage_qty", nullable = false, precision = 15, scale = 3)
    private BigDecimal netShortageQty = BigDecimal.ZERO;

    @Column(name = "required_by_date", nullable = false)
    private LocalDate requiredByDate;

    @Column(name = "suggested_order_date", nullable = false)
    private LocalDate suggestedOrderDate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "preferred_supplier_id")
    private Supplier preferredSupplier;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 20)
    private MrpSuggestionStatus status = MrpSuggestionStatus.OPEN;

    @Column(name = "converted_ref_id")
    private Long convertedRefId;

    @Column(name = "converted_ref_number", length = 50)
    private String convertedRefNumber;
}
