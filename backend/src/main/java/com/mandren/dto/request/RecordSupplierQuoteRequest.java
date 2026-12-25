package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record RecordSupplierQuoteRequest(
        @NotNull Long supplierId,
        String quoteNumber,
        LocalDate validUntil,
        String paymentTerms,
        String remarks,
        @NotEmpty @Valid List<QuoteLineRequest> items
) {
    public record QuoteLineRequest(
            @NotNull Long itemId,
            Long requisitionItemId,
            @NotNull @DecimalMin(value = "0.001") BigDecimal quantity,
            @NotNull @DecimalMin(value = "0.00") BigDecimal unitPrice,
            BigDecimal gstPercent,
            BigDecimal freightOrOtherCharges,
            Integer leadTimeDays,
            String remarks
    ) {}
}
