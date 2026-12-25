package com.mandren.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OpeningStockItemRequest {

    @NotNull(message = "Item is required")
    private Long itemId;

    @NotNull(message = "Quantity is required")
    @DecimalMin(value = "0.001", message = "Quantity must be greater than zero")
    private BigDecimal quantity;

    private String lotCode;

    private LocalDate expiryDate;

    private BigDecimal unitCost;

    public OpeningStockItemRequest(Long itemId, BigDecimal quantity, String lotCode, LocalDate expiryDate) {
        this(itemId, quantity, lotCode, expiryDate, null);
    }

    public OpeningStockItemRequest(Long itemId, BigDecimal quantity) {
        this(itemId, quantity, null, null, null);
    }
}
