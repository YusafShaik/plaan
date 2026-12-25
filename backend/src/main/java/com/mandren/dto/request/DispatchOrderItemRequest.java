package com.mandren.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.List;

public record DispatchOrderItemRequest(
    @NotNull(message = "Sales order item ID is required")
    Long salesOrderItemId,

    @NotNull(message = "Item ID is required")
    Long itemId,

    @NotNull(message = "Dispatch quantity is required")
    @DecimalMin(value = "0.0", message = "Dispatch quantity must be non-negative")
    BigDecimal dispatchQuantity,

    List<String> serialNumbers,
    Long binId
) {
    public DispatchOrderItemRequest(Long salesOrderItemId, Long itemId, BigDecimal dispatchQuantity) {
        this(salesOrderItemId, itemId, dispatchQuantity, null, null);
    }

    public DispatchOrderItemRequest(
            Long salesOrderItemId, Long itemId, BigDecimal dispatchQuantity, List<String> serialNumbers) {
        this(salesOrderItemId, itemId, dispatchQuantity, serialNumbers, null);
    }
}
