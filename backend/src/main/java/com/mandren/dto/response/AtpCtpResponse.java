package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record AtpCtpResponse(
        Long itemId,
        String itemCode,
        String itemName,
        BigDecimal requestedQuantity,
        BigDecimal currentAvailableStock,
        BigDecimal netToProduceQuantity,
        boolean availableToPromiseNow,
        LocalDateTime earliestCapableCompletionAt,
        LocalDate promisedDeliveryDate,
        LocalDate requestedDeliveryDate,
        boolean meetsRequestedDate,
        String bottleneckWorkCenterCode,
        List<RoutingSlotEstimate> routingSteps
) {
    public record RoutingSlotEstimate(
            int sequenceNo,
            String operationName,
            String workCenterCode,
            long estimatedMinutes,
            LocalDateTime startAt,
            LocalDateTime endAt
    ) {}
}
