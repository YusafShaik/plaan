package com.mandren.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record QuotationItemRequest(
        @NotNull(message = "Item is required")
        Long itemId,

        @NotNull(message = "Quantity is required")
        @DecimalMin(value = "0.001", message = "Quantity must be greater than zero")
        BigDecimal quantity,

        @NotNull(message = "Unit price is required")
        @DecimalMin(value = "0.00", message = "Unit price must not be negative")
        BigDecimal unitPrice,

        BigDecimal discountPercent,
        BigDecimal discountAmount,
        BigDecimal gstPercent,
        String hsnCode
) {
    public QuotationItemRequest(Long itemId, BigDecimal quantity, BigDecimal unitPrice) {
        this(itemId, quantity, unitPrice, null, null, null, null);
    }
}
