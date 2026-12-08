package si.plaan.dto.response;

import si.plaan.entity.ApprovalEntityType;
import si.plaan.entity.ApprovalRule;

import java.util.List;

public record ApprovalRuleResponse(
    Long id,
    ApprovalEntityType entityType,
    String name,
    String conditionField,
    String conditionOperator,
    String conditionValue,
    boolean active,
    int priority,
    List<ApprovalRule.StepDefinition> steps
) {}
