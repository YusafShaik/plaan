package com.mandren.dto.response;

import com.mandren.entity.StockSerialStatus;

import java.time.LocalDateTime;

public record StockSerialResponse(
        Long id,
        Long itemId,
        String itemCode,
        String itemName,
        String serialNumber,
        String lotCode,
        Long warehouseId,
        String warehouseName,
        StockSerialStatus status,
        Long sourceGrnId,
        String sourceGrnNumber,
        Long sourceMoId,
        String sourceMoNumber,
        Long consumedMoId,
        String consumedMoNumber,
        Long dispatchId,
        String dispatchNumber,
        Long customerId,
        String customerName,
        LocalDateTime createdAt
) {}
