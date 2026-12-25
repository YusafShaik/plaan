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
@Table(name = "subscription_plans")
public class SubscriptionPlan extends BaseEntity {

    @Column(nullable = false, unique = true, length = 30)
    private String code;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "max_users", nullable = false)
    private Integer maxUsers;

    @Column(name = "max_warehouses", nullable = false)
    private Integer maxWarehouses;

    @Builder.Default
    @Column(name = "monthly_price_inr", nullable = false, precision = 12, scale = 2)
    private BigDecimal monthlyPriceInr = BigDecimal.ZERO;

    @Column(name = "features_summary", length = 500)
    private String featuresSummary;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;
}
