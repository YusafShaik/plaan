package com.mandren.dto.request;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDateTime;

public record RescheduleOperationRequest(
        @NotNull(message = "Scheduled start time is required")
        LocalDateTime scheduledStartAt,
        LocalDateTime scheduledEndAt,
        String workCenterCode,
        boolean allowOverload
) {}
