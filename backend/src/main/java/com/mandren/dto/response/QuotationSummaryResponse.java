package com.mandren.dto.response;

import java.math.BigDecimal;

public record QuotationSummaryResponse(
        long totalQuotations,
        long draftCount,
        long sentCount,
        long acceptedCount,
        long convertedCount,
        BigDecimal openPipelineValue
) {}
