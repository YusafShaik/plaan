package com.mandren.dto.response;

import com.mandren.entity.InspectionType;

import java.math.BigDecimal;

public record InspectionSummaryItemPerformanceResponse(
    Long itemId,
    String itemCode,
    String itemName,
    InspectionType inspectionType,
    BigDecimal inspectedQuantity,
    BigDecimal acceptedQuantity,
    BigDecimal rejectedQuantity,
    BigDecimal acceptanceRate,
    BigDecimal rejectionRate,
    String unitOfMeasure
) {}
