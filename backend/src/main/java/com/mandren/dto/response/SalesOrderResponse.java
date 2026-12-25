package com.mandren.dto.response;

import com.mandren.entity.ApprovalState;
import com.mandren.entity.SalesOrderStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public record SalesOrderResponse(
    Long id,
    String orderNumber,
    Long customerId,
    String customerCode,
    String customerName,
    Long dispatchWarehouseId,
    String warehouseCode,
    String warehouseName,
    LocalDate orderDate,
    LocalDate expectedDeliveryDate,
    String customerPoReference,
    String billingAddress,
    String shippingAddress,
    String notes,
    SalesOrderStatus status,
    ApprovalState approvalState,
    BigDecimal subtotal,
    BigDecimal discountAmount,
    BigDecimal taxAmount,
    BigDecimal cgstAmount,
    BigDecimal sgstAmount,
    BigDecimal igstAmount,
    String gstMode,
    List<HsnTaxSummaryResponse> hsnSummary,
    BigDecimal totalAmount,
    String currency,
    int itemsCount,
    List<SalesOrderItemResponse> items,
    Map<String, Object> customFields,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
