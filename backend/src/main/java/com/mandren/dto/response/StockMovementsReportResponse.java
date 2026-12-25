package com.mandren.dto.response;

public record StockMovementsReportResponse(
    StockMovementsSummaryResponse summary,
    PageResponse<StockMovementsRowResponse> movements
) {}
