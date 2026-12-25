package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record CreatePurchaseRequisitionRequest(
        String department,
        LocalDate requiredByDate,
        @NotNull(message = "Receiving warehouse is required")
        Long receivingWarehouseId,
        String notes,
        @NotEmpty(message = "At least one item is required")
        @Valid
        List<PurchaseRequisitionItemRequest> items
) {
    public record PurchaseRequisitionItemRequest(
            @NotNull Long itemId,
            @NotNull @DecimalMin(value = "0.001") BigDecimal quantity,
            BigDecimal estimatedUnitPrice,
            String notes
    ) {}
}
