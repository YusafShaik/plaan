package com.mandren.dto.response;

public record BackfillDocumentsResultResponse(
        int purchaseInvoicesMigrated,
        int expensesMigrated
) {}
