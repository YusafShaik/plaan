package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import com.mandren.entity.SalesOrderStatus;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record CreateSalesOrderRequest(
    String orderNumber,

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

    SalesOrderStatus status,

    @NotEmpty(message = "At least one item is required in the sales order")
    @Valid
    List<SalesOrderItemRequest> items,

    Map<String, Object> customFields
) {
    public CreateSalesOrderRequest(
            String orderNumber, Long customerId, Long dispatchWarehouseId, LocalDate orderDate,
            LocalDate expectedDeliveryDate, String customerPoReference, String billingAddress,
            String shippingAddress, String notes, SalesOrderStatus status, List<SalesOrderItemRequest> items) {
        this(orderNumber, customerId, dispatchWarehouseId, orderDate, expectedDeliveryDate,
                customerPoReference, billingAddress, shippingAddress, notes, status, items, null);
    }
}
