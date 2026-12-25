package com.mandren.dto.request;

import java.math.BigDecimal;

public record ConvertMrpMoLineRequest(
        Long suggestionId,
        BigDecimal quantity,
        Long sourceWarehouseId,
        Long finishedGoodsWarehouseId
) {}
