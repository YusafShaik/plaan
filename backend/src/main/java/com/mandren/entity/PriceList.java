package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "price_lists",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_price_lists_org_code", columnNames = {"organization_id", "code"})
    }
)
public class PriceList extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(nullable = false, length = 40)
    private String code;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(length = 500)
    private String notes;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;

    @OneToMany(mappedBy = "priceList", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<PriceListItem> items = new ArrayList<>();

    public void addItem(PriceListItem item) {
        items.add(item);
        item.setPriceList(this);
    }

    public void clearItems() {
        items.clear();
    }
}
