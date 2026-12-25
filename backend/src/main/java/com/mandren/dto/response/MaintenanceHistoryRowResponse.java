package com.mandren.dto.response;

import com.mandren.entity.MaintenanceWorkOrderPriority;
import com.mandren.entity.MaintenanceWorkOrderType;

import java.time.LocalDateTime;

public record MaintenanceHistoryRowResponse(
    Long workOrderId,
    String workOrderNumber,
    Long equipmentId,
    String equipmentCode,
    String equipmentName,
    MaintenanceWorkOrderType maintenanceType,
    Long maintenancePlanId,
    String maintenancePlanName,
    MaintenanceWorkOrderPriority priority,
    String technician,
    LocalDateTime actualStartAt,
    LocalDateTime actualEndAt,
    Integer durationMinutes,
    String workPerformed,
    Boolean machineOperational,
    String completionRemarks
) {}
