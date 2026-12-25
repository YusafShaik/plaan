package com.mandren.dto.response;

import java.math.BigDecimal;

public record EligibleGrnItemResponse(
    Long goodsReceiptItemId,
    Long purchaseOrderItemId,
    Long itemId,
    String itemCode,
    String itemName,
    String unitOfMeasure,
    String hsnCode,
    BigDecimal quantity,
    BigDecimal defaultUnitPrice,
    BigDecimal discountPercent,
    BigDecimal gstPercent,
    BigDecimal lineAmount
) {}
