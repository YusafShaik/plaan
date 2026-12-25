package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import com.mandren.entity.DispatchOrderStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record CreateDispatchOrderRequest(
    String dispatchNumber,

    @NotNull(message = "Sales order ID is required")
    Long salesOrderId,

    @NotNull(message = "Dispatch date is required")
    LocalDate dispatchDate,

    String shippingAddress,
    String transporterName,
    String vehicleNumber,
    String transportReference,
    BigDecimal freightAmount,
    String notes,

    DispatchOrderStatus status,

    @NotEmpty(message = "At least one item is required for dispatch")
    @Valid
    List<DispatchOrderItemRequest> items
) {}
