package com.mandren.dto.response;

import java.math.BigDecimal;

public record PriceListItemResponse(
    Long id,
    Long itemId,
    String itemCode,
    String itemName,
    String unitOfMeasure,
    BigDecimal unitPrice
) {}
