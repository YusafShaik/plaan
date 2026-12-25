package com.mandren.dto.response;

import com.mandren.entity.ProductionOrderStatus;

import java.math.BigDecimal;

public record LinkedProductionOrderSummary(
        Long id,
        String orderNumber,
        BigDecimal productionQuantity,
        BigDecimal receivedQuantity,
        ProductionOrderStatus status
) {}
