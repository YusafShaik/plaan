package com.mandren.dto.response;

public record MaterialConsumptionReportResponse(
    MaterialConsumptionTotalsResponse summary,
    PageResponse<MaterialConsumptionGroupResponse> orders
) {}
