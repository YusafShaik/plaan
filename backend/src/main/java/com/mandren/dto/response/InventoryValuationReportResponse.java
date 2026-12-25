package com.mandren.dto.response;

import com.mandren.entity.ValuationMethod;

import java.math.BigDecimal;
import java.util.List;

public record InventoryValuationReportResponse(
    ValuationMethod organizationValuationMethod,
    BigDecimal totalQuantity,
    BigDecimal totalValuation,
    int itemWarehouseCount,
    List<InventoryValuationRowResponse> items
) {}
