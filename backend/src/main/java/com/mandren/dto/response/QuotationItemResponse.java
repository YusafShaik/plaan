package com.mandren.dto.response;

import java.math.BigDecimal;

public record QuotationItemResponse(
        Long id,
        Long itemId,
        String itemCode,
        String itemName,
        String unitOfMeasure,
        String hsnCode,
        BigDecimal quantity,
        BigDecimal unitPrice,
        BigDecimal discountPercent,
        BigDecimal discountAmount,
        BigDecimal taxableAmount,
        BigDecimal gstPercent,
        BigDecimal cgstAmount,
        BigDecimal sgstAmount,
        BigDecimal igstAmount,
        BigDecimal lineTotal,
        BigDecimal lineAmount
) {}
