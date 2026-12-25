package com.mandren.dto.response;

import java.math.BigDecimal;

public record CustomerCreditSummaryResponse(
    Long customerId,
    String customerCode,
    String customerName,
    BigDecimal creditLimit,
    Integer creditDays,
    BigDecimal interestRatePercent,
    Integer graceDays,
    String creditEnforcement,
    BigDecimal openOrderCommitment,
    BigDecimal outstandingInvoiceAmount,
    BigDecimal creditUsed,
    BigDecimal availableCredit,
    BigDecimal accruedInterest,
    long overdueInvoiceCount
) {}
