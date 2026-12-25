package com.mandren.dto.response;

import java.math.BigDecimal;

public record AbcClassificationRowResponse(
        Long itemId,
        String itemCode,
        String itemName,
        String unitOfMeasure,
        Long warehouseId,
        String warehouseName,
        BigDecimal onHandQty,
        BigDecimal totalValue,
        BigDecimal cumulativeSharePercent,
        String abcClass
) {}
