package com.mandren.dto.response;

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
public class OpeningStockItemResponse {
    private Long id;
    private Long itemId;
    private String itemCode;
    private String itemName;
    private String unitOfMeasure;
    private BigDecimal quantity;
    private String lotCode;
    private LocalDate expiryDate;
    private BigDecimal unitCost;
    private BigDecimal totalValue;
}
