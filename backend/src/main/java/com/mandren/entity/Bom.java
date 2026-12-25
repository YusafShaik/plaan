package com.mandren.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "boms",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_boms_org_code", columnNames = {"organization_id", "bom_code"})
    }
)
public class Bom extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "bom_code", nullable = false, length = 50)
    private String bomCode;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Item product;

    @Builder.Default
    @Column(name = "output_quantity", nullable = false, precision = 15, scale = 4)
    private BigDecimal outputQuantity = BigDecimal.ONE;

    /**
     * Expected process yield % of theoretical output (100 = discrete / full recovery).
     * Process recipes use e.g. 92 for 8% process loss.
     */
    @Builder.Default
    @Column(name = "expected_yield_percent", nullable = false, precision = 8, scale = 2, columnDefinition = "numeric(8,2) default 100.00")
    private BigDecimal expectedYieldPercent = new BigDecimal("100.00");

    /** Phantom sub-assemblies always explode into components instead of netting against stock. */
    @Builder.Default
    @Column(name = "is_phantom", nullable = false, columnDefinition = "boolean default false")
    private boolean phantom = false;

    @Column(name = "unit_of_measure", nullable = false, length = 30)
    private String unitOfMeasure;

    @Builder.Default
    @Column(name = "revision", nullable = false, length = 20, columnDefinition = "varchar(20) default 'Rev A'")
    private String revision = "Rev A";

    @Column(name = "effective_from")
    private LocalDate effectiveFrom;

    @Column(name = "effective_to")
    private LocalDate effectiveTo;

    @Builder.Default
    @Column(name = "is_default", nullable = false, columnDefinition = "boolean default true")
    private boolean defaultBom = true;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_bom_id")
    private Bom parentBom;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 20)
    private BomStatus status = BomStatus.DRAFT;

    @Column(length = 1000)
    private String notes;

    @Builder.Default
    @OneToMany(mappedBy = "bom", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<BomItem> items = new ArrayList<>();
}
