package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;

public record SaveCustomMetricRequest(
    @NotBlank(message = "Metric name is required")
    String name,

    String module,

    @NotBlank(message = "Entity type is required")
    String entityType,

    @NotBlank(message = "Aggregation is required")
    String aggregation,

    String targetField,

    String filterField,

    String filterOperator,

    String filterValue,

    String format,

    Boolean active
) {}
