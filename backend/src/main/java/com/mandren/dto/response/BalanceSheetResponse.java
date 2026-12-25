package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record BalanceSheetResponse(
        LocalDate asOfDate,
        List<AccountLine> assetLines,
        List<AccountLine> liabilityLines,
        List<AccountLine> equityLines,
        BigDecimal currentPeriodProfit,
        BigDecimal totalAssets,
        BigDecimal totalLiabilities,
        BigDecimal totalEquity,
        BigDecimal totalLiabilitiesAndEquity
) {
    public record AccountLine(
            Long accountId,
            String accountCode,
            String accountName,
            BigDecimal balance
    ) {}
}
