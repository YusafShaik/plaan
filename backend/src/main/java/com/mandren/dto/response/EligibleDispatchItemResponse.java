package com.mandren.dto.response;

import java.math.BigDecimal;

public record EligibleDispatchItemResponse(
    Long dispatchOrderItemId,
    Long salesOrderItemId,
    Long itemId,
    String itemCode,
    String itemName,
    String unitOfMeasure,
    String hsnCode,
    BigDecimal quantity,
    BigDecimal unitPrice,
    BigDecimal discountPercent,
    BigDecimal gstPercent,
    BigDecimal lineAmount
) {}
