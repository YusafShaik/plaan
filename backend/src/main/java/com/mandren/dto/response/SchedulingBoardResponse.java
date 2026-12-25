package com.mandren.dto.response;

import com.mandren.entity.WorkCenterCalendarEntryType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record SchedulingBoardResponse(
        LocalDate fromDate,
        LocalDate toDate,
        List<WorkCenterLane> workCenters,
        List<ScheduledOperationBar> operations,
        List<BlackoutBlock> blackouts,
        int scheduledCount,
        int unscheduledCount,
        int conflictCount
) {
    public record WorkCenterLane(
            Long id,
            String code,
            String name,
            Integer shiftsPerDay,
            BigDecimal hoursPerShift,
            BigDecimal efficiencyPercent,
            BigDecimal dailyCapacityHours,
            String equipmentCode,
            String equipmentName,
            double utilizationPercent
    ) {}

    public record ScheduledOperationBar(
            Long id,
            Long productionOrderId,
            String orderNumber,
            String orderStatus,
            String productCode,
            String productName,
            BigDecimal productionQuantity,
            int sequenceNo,
            String operationName,
            String workCenterCode,
            String workCenterName,
            String status,
            long durationMinutes,
            LocalDateTime scheduledStartAt,
            LocalDateTime scheduledEndAt,
            Long predecessorOpId,
            boolean hasConflict,
            boolean hasBlackoutOverlap
    ) {}

    public record BlackoutBlock(
            String key,
            Long calendarId,
            String source,
            WorkCenterCalendarEntryType entryType,
            String workCenterCode,
            String title,
            LocalDateTime startAt,
            LocalDateTime endAt,
            boolean editable
    ) {}
}
