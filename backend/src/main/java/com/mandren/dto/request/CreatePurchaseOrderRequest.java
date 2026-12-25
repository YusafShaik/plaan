package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import com.mandren.entity.PurchaseOrderStatus;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record CreatePurchaseOrderRequest(
    String poNumber,

    @NotNull(message = "Supplier is required")
    Long supplierId,

    @NotNull(message = "Receiving warehouse is required")
    Long receivingWarehouseId,

    @NotNull(message = "Order date is required")
    LocalDate orderDate,

    LocalDate expectedDeliveryDate,

    String notes,

    PurchaseOrderStatus status,

    @NotEmpty(message = "At least one item is required in the purchase order")
    @Valid
    List<PurchaseOrderItemRequest> items,

    Map<String, Object> customFields
) {
    public CreatePurchaseOrderRequest(
            String poNumber, Long supplierId, Long receivingWarehouseId, LocalDate orderDate,
            LocalDate expectedDeliveryDate, String notes, PurchaseOrderStatus status,
            List<PurchaseOrderItemRequest> items) {
        this(poNumber, supplierId, receivingWarehouseId, orderDate, expectedDeliveryDate, notes, status, items, null);
    }
}
