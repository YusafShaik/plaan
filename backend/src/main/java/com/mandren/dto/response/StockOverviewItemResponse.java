package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;

public record StockOverviewItemResponse(
        Long itemId,
        String itemCode,
        String itemName,
        Long itemTypeId,
        String itemTypeName,
        Long warehouseId,
        String warehouseCode,
        String warehouseName,
        BigDecimal onHandQuantity,
        BigDecimal pendingInspectionQuantity,
        BigDecimal rejectedQuantity,
        BigDecimal reservedQuantity,
        BigDecimal availableQuantity,
        String unitOfMeasure,
        String lotCode,
        LocalDate expiryDate
) {
    /** Constructor used by JPQL stock aggregation (on-hand + lot). Holds/reservations filled later. */
    public StockOverviewItemResponse(
            Long itemId,
            String itemCode,
            String itemName,
            Long itemTypeId,
            String itemTypeName,
            Long warehouseId,
            String warehouseCode,
            String warehouseName,
            BigDecimal onHandQuantity,
            String unitOfMeasure,
            String lotCode,
            LocalDate expiryDate) {
        this(
                itemId,
                itemCode,
                itemName,
                itemTypeId,
                itemTypeName,
                warehouseId,
                warehouseCode,
                warehouseName,
                onHandQuantity,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                onHandQuantity != null ? onHandQuantity : BigDecimal.ZERO,
                unitOfMeasure,
                lotCode,
                expiryDate);
    }
}
