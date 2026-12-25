package com.mandren.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record PriceListItemRequest(
    @NotNull Long itemId,
    @NotNull @DecimalMin(value = "0.00") BigDecimal unitPrice
) {}
