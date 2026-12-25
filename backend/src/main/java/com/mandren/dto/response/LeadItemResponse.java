package com.mandren.dto.response;

import java.math.BigDecimal;

public record LeadItemResponse(
    Long id,
    Long itemId,
    String itemCode,
    String itemName,
    String unitOfMeasure,
    String itemDescription,
    BigDecimal estimatedQuantity,
    BigDecimal targetUnitPrice
) {}
