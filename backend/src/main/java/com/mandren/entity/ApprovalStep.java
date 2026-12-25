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

import java.time.LocalDateTime;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "approval_steps")
public class ApprovalStep extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "approval_request_id", nullable = false)
    private ApprovalRequest approvalRequest;

    @Column(name = "step_order", nullable = false)
    private int stepOrder;

    @Column(name = "step_name", nullable = false, length = 120)
    private String stepName;

    @Column(name = "approver_type", nullable = false, length = 20)
    @Builder.Default
    private String approverType = "ROLE";

    @Enumerated(EnumType.STRING)
    @Column(name = "approver_role", length = 40)
    private Role approverRole;

    @Column(name = "approver_user_id")
    private Long approverUserId;

    @Column(name = "approver_org_role_id")
    private Long approverOrgRoleId;

    @Column(name = "approver_org_role_name", length = 80)
    private String approverOrgRoleName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private ApprovalStepStatus status = ApprovalStepStatus.WAITING;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "acted_by_id")
    private User actedBy;

    @Column(name = "acted_at")
    private LocalDateTime actedAt;

    @Column(length = 500)
    private String comments;
}
