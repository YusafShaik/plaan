package com.mandren.dto.request;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record GenerateCycleCountRequest(
        @NotNull(message = "Warehouse is required")
        Long warehouseId,
        String zone,
        String abcClass,
        Long binId,
        LocalDate countDate,
        String notes
) {}
