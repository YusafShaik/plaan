package com.mandren.dto.response;

import com.mandren.entity.PaymentMethod;

import java.math.BigDecimal;

public record ExpenseReportPaymentBreakdownResponse(
    PaymentMethod paymentMethod,
    BigDecimal amount,
    BigDecimal percentage
) {}
