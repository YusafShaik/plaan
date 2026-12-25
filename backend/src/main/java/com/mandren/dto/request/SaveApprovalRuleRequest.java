package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import com.mandren.entity.ApprovalEntityType;
import com.mandren.entity.Role;

import java.util.List;

public record SaveApprovalRuleRequest(
    @NotNull(message = "Entity type is required")
    ApprovalEntityType entityType,

    @NotBlank(message = "Rule name is required")
    String name,

    String conditionField,

    String conditionOperator,

    String conditionValue,

    Boolean active,

    Integer priority,

    @NotEmpty(message = "At least one approval step is required")
    @Valid
    List<StepRequest> steps
) {
    public record StepRequest(
        Integer stepOrder,
        @NotBlank(message = "Step name is required")
        String stepName,
        String approverType,
        Role approverRole,
        Long approverUserId,
        Long approverOrgRoleId,
        String approverOrgRoleName
    ) {
        public StepRequest(String stepName, String approverType, Role approverRole, Long approverUserId) {
            this(null, stepName, approverType, approverRole, approverUserId, null, null);
        }
    }
}
