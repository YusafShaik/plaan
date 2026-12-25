package com.mandren.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import com.mandren.entity.WbsTaskStatus;

import java.math.BigDecimal;
import java.time.LocalDate;

public record WbsTaskRequest(
        Long parentTaskId,
        @NotBlank(message = "WBS code is required")
        String wbsCode,
        @NotBlank(message = "Task title is required")
        String title,
        @DecimalMin(value = "0.0", message = "Budget cannot be negative")
        BigDecimal budgetedCost,
        LocalDate plannedStartDate,
        LocalDate plannedEndDate,
        WbsTaskStatus status
) {}
