package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CustomerInterestChargeResponse(
    Long id,
    Long customerId,
    String customerCode,
    String customerName,
    Long salesInvoiceId,
    String invoiceNumber,
    LocalDate asOfDate,
    int overdueDays,
    BigDecimal principalAmount,
    BigDecimal ratePercent,
    BigDecimal interestAmount,
    String status,
    String notes
) {}
