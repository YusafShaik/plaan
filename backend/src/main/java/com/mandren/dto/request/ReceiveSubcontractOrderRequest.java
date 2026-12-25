package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record ReceiveSubcontractOrderRequest(
    LocalDate receivedDate,
    String lotNumber,
    LocalDate expiryDate,
    String notes,
    @NotEmpty @Valid List<ReceiveLine> outputs
) {
    public ReceiveSubcontractOrderRequest(List<ReceiveLine> outputs) {
        this(null, null, null, null, outputs);
    }

    public record ReceiveLine(
        @NotNull Long outputLineId,
        @NotNull BigDecimal receivedQuantity,
        BigDecimal rejectedQuantity,
        BigDecimal scrapQuantity,
        String lotNumber,
        LocalDate expiryDate
    ) {
        public ReceiveLine(Long outputLineId, BigDecimal receivedQuantity) {
            this(outputLineId, receivedQuantity, null, null, null, null);
        }
    }
}
