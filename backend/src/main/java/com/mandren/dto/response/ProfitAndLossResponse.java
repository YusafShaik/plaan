package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record ProfitAndLossResponse(
        LocalDate fromDate,
        LocalDate toDate,
        List<AccountLine> revenueLines,
        List<AccountLine> cogsLines,
        List<AccountLine> operatingExpenseLines,
        BigDecimal totalRevenue,
        BigDecimal totalCogs,
        BigDecimal grossProfit,
        BigDecimal totalOperatingExpenses,
        BigDecimal netProfit
) {
    public record AccountLine(
            Long accountId,
            String accountCode,
            String accountName,
            BigDecimal amount
    ) {}
}
