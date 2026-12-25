package com.mandren.dto.request;

import jakarta.validation.constraints.NotNull;
import com.mandren.entity.PurchaseOrderStatus;

public record UpdatePurchaseOrderStatusRequest(
    @NotNull(message = "Status is required")
    PurchaseOrderStatus status
) {}
