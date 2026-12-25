package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.List;

public record UpdateCycleCountItemsRequest(
        @NotEmpty(message = "At least one count entry is required")
        @Valid
        List<ItemCountEntry> items,
        String notes
) {
    public record ItemCountEntry(
            @NotNull(message = "Cycle count item ID is required")
            Long cycleCountItemId,

            @DecimalMin(value = "0.0", message = "Counted quantity cannot be negative")
            BigDecimal countedQty,

            String notes
    ) {}
}
