package si.plaan.dto.response;

import si.plaan.entity.ApprovalStepStatus;
import si.plaan.entity.Role;

import java.time.LocalDateTime;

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
    String comments
) {}
