package com.mandren.dto.request;

import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record AwardRfqLinesRequest(
        Long receivingWarehouseId,
        @NotEmpty(message = "Select at least one quote line to award")
        List<Long> quoteItemIds
) {}
