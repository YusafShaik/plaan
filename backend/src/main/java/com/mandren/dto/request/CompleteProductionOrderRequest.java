package com.mandren.dto.request;

import java.math.BigDecimal;

public record CompleteProductionOrderRequest(
        Boolean shortClose,
        BigDecimal scrapQuantity,
        String scrapReason,
        Boolean overrideIncompleteOperations
) {}
