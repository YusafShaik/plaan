package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;

public record GoodsReceiptItemResponse(
    Long id,
    Long purchaseOrderItemId,
    Long itemId,
    String itemCode,
    String itemName,
    String unitOfMeasure,
    BigDecimal orderedQuantity,
    BigDecimal previouslyReceivedQuantity,
    BigDecimal receivedQuantity,
    BigDecimal remainingQuantity,
    String lotCode,
    LocalDate expiryDate
) {}
