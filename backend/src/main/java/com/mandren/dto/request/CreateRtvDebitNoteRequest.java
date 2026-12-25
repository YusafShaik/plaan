package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record CreateRtvDebitNoteRequest(
        LocalDate debitNoteDate,
        Long supplierId,
        Long purchaseInvoiceId,
        Long incomingInspectionId,
        Long warehouseId,
        @NotBlank String reason,
        String notes,
        @NotEmpty @Valid List<RtvLineRequest> items
) {
    public record RtvLineRequest(
            @NotNull Long itemId,
            Long purchaseInvoiceItemId,
            @NotNull @DecimalMin(value = "0.001") BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal gstPercent,
            String hsnCode
    ) {}
}
