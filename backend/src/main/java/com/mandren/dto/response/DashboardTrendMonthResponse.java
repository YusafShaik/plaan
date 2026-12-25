package com.mandren.dto.response;

import java.math.BigDecimal;

public record DashboardTrendMonthResponse(
        String monthKey,
        String monthLabel,
        BigDecimal salesInvoiced,
        BigDecimal purchasesInvoiced
) {}
