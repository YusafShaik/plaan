package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;

import java.math.BigDecimal;

public record UpdateWorkCenterRequest(
    @NotBlank String name,
    String description,
    BigDecimal hourlyRate,
    BigDecimal overheadRatePerHour,
    Integer shiftsPerDay,
    BigDecimal hoursPerShift,
    BigDecimal efficiencyPercent,
    Long equipmentId
) {
    public UpdateWorkCenterRequest(String name, String description) {
        this(name, description, null, null, null, null, null, null);
    }

    public UpdateWorkCenterRequest(
            String name, String description,
            BigDecimal hourlyRate, BigDecimal overheadRatePerHour) {
        this(name, description, hourlyRate, overheadRatePerHour, null, null, null, null);
    }
}
