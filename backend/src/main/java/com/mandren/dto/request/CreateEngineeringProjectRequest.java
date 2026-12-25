package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record CreateEngineeringProjectRequest(
        String projectCode,
        @NotBlank(message = "Project name is required")
        String projectName,
        @NotNull(message = "Customer is required")
        Long customerId,
        @NotNull(message = "Contract value is required")
        @DecimalMin(value = "0.0", message = "Contract value cannot be negative")
        BigDecimal contractValue,
        LocalDate startDate,
        LocalDate targetEndDate,
        String managerName,
        String notes,
        @Valid List<WbsTaskRequest> wbsTasks,
        @Valid List<BillingMilestoneRequest> milestones
) {}
