package com.mandren.dto.request;

import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record SalesInvoiceItemRequest(
    @NotNull(message = "Dispatch order item ID is required")
    Long dispatchOrderItemId,
    BigDecimal discountPercent,
    BigDecimal discountAmount,
    BigDecimal gstPercent,
    String hsnCode
) {}
