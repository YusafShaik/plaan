package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record UpdateSalesOrderRequest(
    @NotNull(message = "Customer is required")
    Long customerId,

    @NotNull(message = "Dispatch warehouse is required")
    Long dispatchWarehouseId,

    @NotNull(message = "Order date is required")
    LocalDate orderDate,

    LocalDate expectedDeliveryDate,

    String customerPoReference,

    String billingAddress,

    String shippingAddress,

    String notes,

    @NotEmpty(message = "At least one item is required in the sales order")
    @Valid
    List<SalesOrderItemRequest> items,

    Map<String, Object> customFields
) {
    public UpdateSalesOrderRequest(
            Long customerId, Long dispatchWarehouseId, LocalDate orderDate,
            LocalDate expectedDeliveryDate, String customerPoReference, String billingAddress,
            String shippingAddress, String notes, List<SalesOrderItemRequest> items) {
        this(customerId, dispatchWarehouseId, orderDate, expectedDeliveryDate,
                customerPoReference, billingAddress, shippingAddress, notes, items, null);
    }
}
