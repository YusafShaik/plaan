package com.mandren.dto.request;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CreateMtoProductionOrderRequest(
        BigDecimal productionQuantity,
        Long sourceWarehouseId,
        Long finishedGoodsWarehouseId,
        LocalDate plannedStartDate,
        LocalDate plannedEndDate,
        String notes,
        Boolean releaseImmediately
) {}
