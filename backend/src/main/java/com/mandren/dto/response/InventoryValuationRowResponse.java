package com.mandren.dto.response;

import com.mandren.entity.ValuationMethod;

import java.math.BigDecimal;

public record InventoryValuationRowResponse(
    Long itemId,
    String itemCode,
    String itemName,
    String itemTypeName,
    Long warehouseId,
    String warehouseCode,
    String warehouseName,
    String unitOfMeasure,
    ValuationMethod valuationMethod,
    BigDecimal quantityOnHand,
    BigDecimal weightedUnitCost,
    BigDecimal totalValue
) {}
