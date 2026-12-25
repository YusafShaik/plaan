package com.mandren.dto.response;

import java.math.BigDecimal;

public record WorkCenterLoadRowResponse(
    Long workCenterId,
    String workCenterCode,
    String workCenterName,
    String equipmentCode,
    String equipmentName,
    Integer shiftsPerDay,
    BigDecimal hoursPerShift,
    BigDecimal efficiencyPercent,
    BigDecimal periodCapacityHours,
    BigDecimal plannedHours,
    BigDecimal actualHours,
    BigDecimal utilizationPercent,
    BigDecimal measuredEfficiencyPercent,
    int openOperationCount,
    int completedOperationCount,
    BigDecimal totalScrapQty
) {}
