package com.mandren.dto.response;

import java.math.BigDecimal;

public record BinStockBalanceResponse(
        Long itemId,
        String itemCode,
        String itemName,
        String unitOfMeasure,
        Long warehouseId,
        String warehouseCode,
        String warehouseName,
        Long binId,
        String zone,
        String rack,
        String binCode,
        BigDecimal quantityOnHand
) {}
