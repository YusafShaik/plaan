package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record DashboardOverviewResponse(
        String currency,
        String periodLabel,
        LocalDate periodFrom,
        LocalDate periodTo,
        DashboardMetricsResponse metrics,
        List<DashboardTrendMonthResponse> trend,
        List<InvoiceDay> invoiceActivity,
        DashboardProductionOrdersResponse productionOrders,
        DashboardEquipmentStatusResponse equipmentStatus,
        DashboardAttentionResponse attention
) {
    public record InvoiceDay(LocalDate date, BigDecimal salesInvoiced, BigDecimal purchasesInvoiced) {}
}
