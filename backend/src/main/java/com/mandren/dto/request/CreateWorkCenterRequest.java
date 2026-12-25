package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;

import java.math.BigDecimal;

public record CreateWorkCenterRequest(
    String code,
    @NotBlank String name,
    String description,
    BigDecimal hourlyRate,
    BigDecimal overheadRatePerHour,
    Integer shiftsPerDay,
    BigDecimal hoursPerShift,
    BigDecimal efficiencyPercent,
    Long equipmentId
) {
    public CreateWorkCenterRequest(String code, String name, String description) {
        this(code, name, description, null, null, null, null, null, null);
    }

    public CreateWorkCenterRequest(
            String code, String name, String description,
            BigDecimal hourlyRate, BigDecimal overheadRatePerHour) {
        this(code, name, description, hourlyRate, overheadRatePerHour, null, null, null, null);
    }
}
