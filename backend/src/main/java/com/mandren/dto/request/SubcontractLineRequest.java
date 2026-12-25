package com.mandren.dto.request;

import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SubcontractLineRequest(
    @NotNull Long itemId,
    @NotNull BigDecimal quantity,
    String lotNumber,
    LocalDate expiryDate
) {
    public SubcontractLineRequest(Long itemId, BigDecimal quantity) {
        this(itemId, quantity, null, null);
    }
}
