package com.mandren.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record SalesOrderItemResponse(
    Long id,
    Long itemId,
    String itemCode,
    String itemName,
    String unitOfMeasure,
    String hsnCode,
    BigDecimal orderedQuantity,
    BigDecimal unitPrice,
    BigDecimal discountPercent,
    BigDecimal discountAmount,
    BigDecimal taxableAmount,
    BigDecimal gstPercent,
    BigDecimal cgstAmount,
    BigDecimal sgstAmount,
    BigDecimal igstAmount,
    BigDecimal lineTotal,
    BigDecimal lineAmount,
    BigDecimal dispatchedQuantity,
    BigDecimal pendingQuantity,
    boolean hasActiveBom,
    List<LinkedProductionOrderSummary> linkedProductionOrders
) {}
