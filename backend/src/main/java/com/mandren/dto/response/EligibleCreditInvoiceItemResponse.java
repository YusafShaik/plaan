package com.mandren.dto.response;

import java.math.BigDecimal;

public record EligibleCreditInvoiceItemResponse(
    Long salesInvoiceItemId,
    Long itemId,
    String itemCode,
    String itemName,
    String unitOfMeasure,
    BigDecimal invoicedQuantity,
    BigDecimal previouslyReturnedQuantity,
    BigDecimal returnableQuantity,
    BigDecimal unitPrice,
    BigDecimal lineAmount
) {}
