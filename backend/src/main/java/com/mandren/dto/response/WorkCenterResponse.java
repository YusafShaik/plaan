package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record WorkCenterResponse(
    Long id,
    String code,
    String name,
    String description,
    BigDecimal hourlyRate,
    BigDecimal overheadRatePerHour,
    Integer shiftsPerDay,
    BigDecimal hoursPerShift,
    BigDecimal efficiencyPercent,
    BigDecimal dailyCapacityHours,
    Long equipmentId,
    String equipmentCode,
    String equipmentName,
    boolean active,
    LocalDateTime createdAt
) {}
