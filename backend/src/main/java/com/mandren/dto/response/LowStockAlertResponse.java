package com.mandren.dto.response;

import java.math.BigDecimal;

public record LowStockAlertResponse(
        Long itemId,
        String itemCode,
        String itemName,
        String itemTypeName,
        String unitOfMeasure,
        BigDecimal reorderLevel,
        BigDecimal safetyStock,
        BigDecimal maxStockLevel,
        Integer leadTimeDays,
        BigDecimal onHandQuantity,
        BigDecimal reservedQuantity,
        BigDecimal availableQuantity,
        BigDecimal onOrderQuantity,
        BigDecimal netProjectedQuantity,
        BigDecimal suggestedOrderQuantity,
        String severity
) {}
