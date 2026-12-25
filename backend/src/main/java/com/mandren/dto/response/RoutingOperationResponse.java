package com.mandren.dto.response;

import java.math.BigDecimal;

public record RoutingOperationResponse(
    Long id,
    int sequenceNo,
    String operationName,
    Long workCenterId,
    String workCenterCode,
    String workCenterName,
    BigDecimal standardMinutes,
    boolean ipqcRequired,
    String notes
) {}
