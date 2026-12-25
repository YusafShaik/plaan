package com.mandren.dto.response;

import com.mandren.entity.StockReservationRefType;
import com.mandren.entity.StockReservationStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record StockReservationResponse(
        Long id,
        Long itemId,
        String itemCode,
        String itemName,
        Long warehouseId,
        String warehouseCode,
        String warehouseName,
        StockReservationRefType referenceType,
        Long referenceId,
        String referenceNumber,
        BigDecimal reservedQty,
        BigDecimal fulfilledQty,
        BigDecimal remainingQty,
        StockReservationStatus status,
        LocalDateTime createdAt
) {}
