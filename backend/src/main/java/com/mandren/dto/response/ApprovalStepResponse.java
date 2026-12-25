package com.mandren.dto.response;

import com.mandren.entity.ApprovalStepStatus;
import com.mandren.entity.Role;

import java.time.LocalDateTime;
import java.util.List;

public record ApprovalStepResponse(
    Long id,
    int stepOrder,
    String stepName,
    String approverType,
    Role approverRole,
    Long approverUserId,
    Long approverOrgRoleId,
    String approverOrgRoleName,
    ApprovalStepStatus status,
    Long actedById,
    String actedByName,
    LocalDateTime actedAt,
    String comments,
    List<ApproverPerson> approvers
) {
    public record ApproverPerson(
        Long id,
        String fullName,
        String email
    ) {}
}
