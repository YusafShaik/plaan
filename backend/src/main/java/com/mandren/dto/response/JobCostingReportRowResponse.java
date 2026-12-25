package com.mandren.dto.response;

import com.mandren.entity.ProductionOrderStatus;

import java.math.BigDecimal;
import java.time.LocalDate;

public record JobCostingReportRowResponse(
        Long productionOrderId,
        String orderNumber,
        LocalDate orderDate,
        String productCode,
        String productName,
        ProductionOrderStatus status,
        BigDecimal productionQuantity,
        BigDecimal receivedQuantity,
        BigDecimal scrapQuantity,
        boolean shortClosed,
        BigDecimal plannedMaterialCost,
        BigDecimal actualMaterialCost,
        BigDecimal materialVariance,
        BigDecimal plannedLaborCost,
        BigDecimal actualLaborCost,
        BigDecimal laborVariance,
        BigDecimal overheadCost,
        BigDecimal totalPlannedCost,
        BigDecimal totalActualCost,
        BigDecimal totalVariance,
        BigDecimal unitManufacturedCost,
        Long salesOrderId,
        String salesOrderNumber,
        BigDecimal salesRevenue,
        BigDecimal grossMarginAmount,
        BigDecimal grossMarginPercent,
        String currency
) {}
