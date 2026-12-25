package com.mandren.dto.response;

public record ProductionSummaryTotalsResponse(
    long productionOrders,
    long released,
    long inProgress,
    long completedOrClosed
) {}
