package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record MaintenanceWorkOrderSpareResponse(
        Long id, Long itemId, String itemCode, String itemName, Long warehouseId, String warehouseName,
        String binCode, String lotCode, List<String> serialNumbers, String unitOfMeasure,
        BigDecimal quantity, BigDecimal unitCost, BigDecimal totalCost, Long stockMovementId, LocalDateTime createdAt
) {}
