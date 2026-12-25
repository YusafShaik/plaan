package com.mandren.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "approval_rules")
public class ApprovalRule extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Enumerated(EnumType.STRING)
    @Column(name = "entity_type", nullable = false, length = 40)
    private ApprovalEntityType entityType;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "condition_field", length = 80)
    private String conditionField;

    @Column(name = "condition_operator", nullable = false, length = 20)
    @Builder.Default
    private String conditionOperator = "ALWAYS";

    @Column(name = "condition_value", length = 100)
    private String conditionValue;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;

    @Builder.Default
    @Column(nullable = false)
    private int priority = 10;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "steps", nullable = false, columnDefinition = "jsonb")
    @Builder.Default
    private List<StepDefinition> steps = new ArrayList<>();

    @Getter
    @Setter
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StepDefinition {
        private int stepOrder;
        private String stepName;
        @Builder.Default
        private String approverType = "ROLE";
        private Role approverRole;
        private Long approverUserId;
        private Long approverOrgRoleId;
        private String approverOrgRoleName;
    }
}
