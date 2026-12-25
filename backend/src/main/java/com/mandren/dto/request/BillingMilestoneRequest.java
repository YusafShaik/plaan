package com.mandren.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;

import java.math.BigDecimal;
import java.time.LocalDate;

public record BillingMilestoneRequest(
        Long wbsTaskId,
        Integer sequenceNo,
        @NotBlank(message = "Milestone title is required")
        String title,
        @DecimalMin(value = "0.0", message = "Billing % cannot be negative")
        BigDecimal billingPercent,
        @DecimalMin(value = "0.0", message = "Billing amount cannot be negative")
        BigDecimal billingAmount,
        BigDecimal gstPercent,
        String sacCode,
        LocalDate dueDate
) {}
