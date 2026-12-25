package com.mandren.dto.response;

import com.mandren.entity.ApprovalEntityType;
import com.mandren.entity.ApprovalRule;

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
