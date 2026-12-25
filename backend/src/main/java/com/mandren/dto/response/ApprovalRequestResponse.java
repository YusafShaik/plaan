package com.mandren.dto.response;

import com.mandren.entity.ApprovalEntityType;
import com.mandren.entity.ApprovalRequestStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record ApprovalRequestResponse(
    Long id,
    ApprovalEntityType entityType,
    Long entityId,
    String entityCode,
    String summary,
    BigDecimal amount,
    ApprovalRequestStatus status,
    int currentStepOrder,
    Long requestedById,
    String requestedByName,
    LocalDateTime resolvedAt,
    LocalDateTime createdAt,
    List<ApprovalStepResponse> steps
) {}
