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

import java.time.LocalDateTime;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "organizations")
public class Organization extends BaseEntity {

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, unique = true, length = 60)
    private String slug;

    @Column(length = 60)
    private String country;

    @Column(name = "base_currency", length = 30)
    private String baseCurrency;

    @Column(name = "time_zone", length = 60)
    private String timeZone;

    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Column(name = "valuation_method", nullable = false, length = 24, columnDefinition = "varchar(24) default 'FIFO'")
    @Builder.Default
    private ValuationMethod valuationMethod = ValuationMethod.FIFO;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "subscription_plan_id")
    private SubscriptionPlan subscriptionPlan;

    @Builder.Default
    @Column(name = "subscription_status", nullable = false, length = 30)
    private String subscriptionStatus = "TRIAL";

    @Column(name = "trial_ends_at")
    private LocalDateTime trialEndsAt;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;
}
