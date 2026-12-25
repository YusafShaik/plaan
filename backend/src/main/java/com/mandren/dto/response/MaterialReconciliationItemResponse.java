package com.mandren.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MaterialReconciliationItemResponse {
    private Long materialId;
    private String materialCode;
    private String materialName;
    private BigDecimal issuedQuantity;
    private BigDecimal consumedQuantity;
    private BigDecimal returnedQuantity;
    private BigDecimal remainingQuantity;
    private String unitOfMeasure;
    private boolean reconciled;
}
