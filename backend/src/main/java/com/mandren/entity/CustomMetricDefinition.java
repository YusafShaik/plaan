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

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "custom_metric_definitions")
public class CustomMetricDefinition extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 40)
    private String module;

    @Column(name = "entity_type", nullable = false, length = 40)
    private String entityType;

    @Column(nullable = false, length = 20)
    private String aggregation;

    @Column(name = "target_field", length = 80)
    private String targetField;

    @Column(name = "filter_field", length = 80)
    private String filterField;

    @Column(name = "filter_operator", length = 20)
    private String filterOperator;

    @Column(name = "filter_value", length = 120)
    private String filterValue;

    @Builder.Default
    @Column(nullable = false, length = 20)
    private String format = "NUMBER";

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;
}
