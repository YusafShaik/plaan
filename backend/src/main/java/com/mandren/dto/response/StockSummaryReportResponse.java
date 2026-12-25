package com.mandren.dto.response;

public record StockSummaryReportResponse(
    StockSummaryTotalsResponse summary,
    PageResponse<StockOverviewItemResponse> rows
) {}
