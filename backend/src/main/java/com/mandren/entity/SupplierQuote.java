package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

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
    name = "supplier_quotes",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_rfq_supplier_quote", columnNames = {"rfq_id", "supplier_id"})
    }
)
public class SupplierQuote extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "rfq_id", nullable = false)
    private SupplierRfq rfq;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "supplier_id", nullable = false)
    private Supplier supplier;

    @Column(name = "quote_number", length = 80)
    private String quoteNumber;

    @Column(name = "quote_date", nullable = false)
    private LocalDate quoteDate;

    @Column(name = "valid_until")
    private LocalDate validUntil;

    @Column(name = "payment_terms", length = 255)
    private String paymentTerms;

    @Column(length = 1000)
    private String remarks;

    @Builder.Default
    @Column(name = "total_landed_cost", nullable = false, precision = 15, scale = 2)
    private BigDecimal totalLandedCost = BigDecimal.ZERO;

    @Builder.Default
    @Column(nullable = false, length = 20)
    private String status = "SUBMITTED";

    @Builder.Default
    @OneToMany(mappedBy = "quote", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<SupplierQuoteItem> items = new ArrayList<>();
}
