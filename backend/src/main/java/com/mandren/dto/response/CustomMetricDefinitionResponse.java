package com.mandren.dto.response;

public record CustomMetricDefinitionResponse(
    Long id,
    String name,
    String module,
    String entityType,
    String aggregation,
    String targetField,
    String filterField,
    String filterOperator,
    String filterValue,
    String format,
    boolean active
) {}
