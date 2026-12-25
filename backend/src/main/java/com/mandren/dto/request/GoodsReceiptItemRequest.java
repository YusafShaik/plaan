package com.mandren.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record GoodsReceiptItemRequest(
    @NotNull(message = "Purchase order item ID is required")
    Long purchaseOrderItemId,
    @NotNull(message = "Item ID is required")
    Long itemId,
    @NotNull(message = "Received quantity is required")
    @DecimalMin(value = "0.0", message = "Received quantity must be non-negative")
    BigDecimal receivedQuantity,
    String lotCode,
    LocalDate expiryDate,
    List<String> serialNumbers,
    Long binId
) {
    public GoodsReceiptItemRequest(Long purchaseOrderItemId, Long itemId, BigDecimal receivedQuantity) {
        this(purchaseOrderItemId, itemId, receivedQuantity, null, null, null, null);
    }

    public GoodsReceiptItemRequest(
            Long purchaseOrderItemId, Long itemId, BigDecimal receivedQuantity, String lotCode, LocalDate expiryDate) {
        this(purchaseOrderItemId, itemId, receivedQuantity, lotCode, expiryDate, null, null);
    }

    public GoodsReceiptItemRequest(
            Long purchaseOrderItemId, Long itemId, BigDecimal receivedQuantity,
            String lotCode, LocalDate expiryDate, List<String> serialNumbers) {
        this(purchaseOrderItemId, itemId, receivedQuantity, lotCode, expiryDate, serialNumbers, null);
    }
}
