package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;

public record VendorStockAgingRowResponse(
    Long subcontractOrderId,
    String jobNumber,
    String challanNumber,
    Long supplierId,
    String supplierCode,
    String supplierName,
    LocalDate issuedDate,
    long daysHeld,
    String ageBucket,
    boolean exceedsSec143Limit,
    Long itemId,
    String itemCode,
    String itemName,
    BigDecimal issuedQuantity,
    BigDecimal pendingReturnRatio,
    BigDecimal estimatedMaterialHeldQty,
    String unitOfMeasure,
    String lotNumber
) {}
