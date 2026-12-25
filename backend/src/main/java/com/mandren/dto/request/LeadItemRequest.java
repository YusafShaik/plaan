package com.mandren.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record LeadItemRequest(
    Long id,

    Long itemId,

    @Size(max = 250, message = "Item description cannot exceed 250 characters")
    String itemDescription,

    @NotNull(message = "Estimated quantity is required")
    @DecimalMin(value = "0.001", message = "Estimated quantity must be greater than zero")
    BigDecimal estimatedQuantity,

    @DecimalMin(value = "0.00", message = "Target unit price cannot be negative")
    BigDecimal targetUnitPrice
) {}
