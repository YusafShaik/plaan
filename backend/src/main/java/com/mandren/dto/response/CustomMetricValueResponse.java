package com.mandren.dto.response;

import java.math.BigDecimal;

public record CustomMetricValueResponse(
    Long id,
    String name,
    String module,
    String entityType,
    String aggregation,
    String format,
    BigDecimal value
) {}
