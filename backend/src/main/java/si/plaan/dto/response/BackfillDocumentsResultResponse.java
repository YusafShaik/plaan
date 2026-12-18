package si.plaan.dto.response;

public record BackfillDocumentsResultResponse(
        int purchaseInvoicesMigrated,
        int expensesMigrated
) {}
