package com.mandren.dto.response;

public record ItemSummaryResponse(
    long totalItems,
    long activeItems,
    long inactiveItems
) {}
