package com.mandren.dto.request;

import java.math.BigDecimal;

public record CompleteOperationRequest(
    BigDecimal setupMinutes,
    BigDecimal actualMinutes,
    BigDecimal scrapQty,
    Long operatorId,
    String operatorName
) {}
