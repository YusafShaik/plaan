package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record LinkOrderToProjectRequest(
        @NotBlank(message = "Order type is required (SALES_ORDER, PURCHASE_ORDER, PRODUCTION_ORDER, EXPENSE)")
        String orderType,
        @NotNull(message = "Order ID is required")
        Long orderId,
        Long wbsTaskId
) {}
