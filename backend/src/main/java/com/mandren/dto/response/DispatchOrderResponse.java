package com.mandren.dto.response;

import com.mandren.entity.DispatchOrderStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record DispatchOrderResponse(
    Long id,
    String dispatchNumber,
    Long salesOrderId,
    String salesOrderNumber,
    Long customerId,
    String customerCode,
    String customerName,
    Long dispatchWarehouseId,
    String dispatchWarehouseCode,
    String dispatchWarehouseName,
    LocalDate dispatchDate,
    String shippingAddress,
    String transporterName,
    String transporterId,
    String vehicleNumber,
    String ewayBillNumber,
    LocalDateTime ewayBillValidUntil,
    String transportReference,
    BigDecimal freightAmount,
    String notes,
    DispatchOrderStatus status,
    LocalDateTime postedAt,
    int itemsCount,
    BigDecimal totalQuantityDispatched,
    List<DispatchOrderItemResponse> items,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
