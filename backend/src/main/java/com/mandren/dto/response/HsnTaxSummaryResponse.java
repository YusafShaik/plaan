package com.mandren.dto.response;

import java.math.BigDecimal;

/** HSN + GST-rate tax slab aggregation for GSTR-1 and invoice PDFs. */
public record HsnTaxSummaryResponse(
    String hsnCode,
    BigDecimal gstPercent,
    BigDecimal taxableAmount,
    BigDecimal cgstAmount,
    BigDecimal sgstAmount,
    BigDecimal igstAmount,
    BigDecimal totalTaxAmount
) {}
