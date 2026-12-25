package com.mandren.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StockTransferItemResponse {
    private Long id;
    private Long itemId;
    private String itemCode;
    private String itemName;
    private String unitOfMeasure;
    private BigDecimal transferQuantity;
    private BigDecimal onHandInSource;
}
