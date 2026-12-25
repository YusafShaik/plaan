package com.mandren.dto.response;

public record WarehouseSummaryResponse(
    long totalWarehouses,
    long activeWarehouses,
    long inactiveWarehouses
) {}
