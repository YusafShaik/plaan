package com.mandren.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "items",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_items_org_code", columnNames = {"organization_id", "item_code"})
    }
)
public class Item extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "item_code", nullable = false, length = 50)
    private String itemCode;

    @Column(nullable = false, length = 120)
    private String name;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_type_id", nullable = false)
    private ItemType itemType;

    @Column(name = "unit_of_measure", nullable = false, length = 30)
    private String unitOfMeasure;

    /** Optional pack/case UOM (e.g. Case). Stock remains in {@link #unitOfMeasure}. */
    @Column(name = "alternate_unit_of_measure", length = 30)
    private String alternateUnitOfMeasure;

    /** Base units contained in one alternate unit (e.g. 12 pcs per case). */
    @Column(name = "units_per_alternate", precision = 12, scale = 4)
    private BigDecimal unitsPerAlternate;

    /** India GST HSN / SAC code (optional). */
    @Column(name = "hsn_code", length = 16)
    private String hsnCode;

    /** Default India GST slab % (e.g. 0, 5, 12, 18, 28) for this SKU. */
    @Column(name = "default_gst_percent", precision = 5, scale = 2)
    private BigDecimal defaultGstPercent;

    /** Optional barcode / EAN / UPC for scan lookup. */
    @Column(length = 64)
    private String barcode;

    /** Style / parent SKU; null = standalone or parent itself. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_item_id")
    private Item parentItem;

    /** Variant axis values, e.g. {"Size":"M","Color":"Blue"}. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "variant_attributes", columnDefinition = "jsonb")
    @Builder.Default
    private Map<String, Object> variantAttributes = new LinkedHashMap<>();

    @Column(length = 500)
    private String description;

    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Column(name = "valuation_method", length = 24)
    private ValuationMethod valuationMethod;

    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Column(name = "tracking_mode", nullable = false, length = 20, columnDefinition = "varchar(20) default 'NONE'")
    @Builder.Default
    private ItemTrackingMode trackingMode = ItemTrackingMode.NONE;

    @Column(name = "reorder_level", precision = 15, scale = 3)
    private BigDecimal reorderLevel;

    @Column(name = "safety_stock", precision = 15, scale = 3)
    private BigDecimal safetyStock;

    @Column(name = "max_stock_level", precision = 15, scale = 3)
    private BigDecimal maxStockLevel;

    @Column(name = "lead_time_days")
    private Integer leadTimeDays;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "selling_price", precision = 15, scale = 2)
    private BigDecimal sellingPrice;

    @Builder.Default
    @Column(nullable = false, columnDefinition = "boolean default true")
    private boolean sellable = true;

    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Column(name = "approval_state", length = 30)
    @Builder.Default
    private ApprovalState approvalState = ApprovalState.NOT_REQUIRED;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "custom_fields", columnDefinition = "jsonb")
    @Builder.Default
    private Map<String, Object> customFields = new LinkedHashMap<>();
}
