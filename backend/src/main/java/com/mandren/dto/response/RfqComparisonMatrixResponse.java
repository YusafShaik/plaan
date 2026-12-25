package com.mandren.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record RfqComparisonMatrixResponse(
        Long rfqId,
        String rfqNumber,
        String title,
        Long requisitionId,
        String prNumber,
        List<SupplierColumn> suppliers,
        List<ItemComparisonRow> rows
) {
    public record SupplierColumn(
            Long supplierId,
            String supplierCode,
            String supplierName,
            Long quoteId,
            String quoteNumber,
            BigDecimal totalLandedCost,
            String paymentTerms
    ) {}

    public record ItemComparisonRow(
            Long itemId,
            String itemCode,
            String itemName,
            String unitOfMeasure,
            BigDecimal requestedQuantity,
            Long lowestCostQuoteItemId,
            Long fastestLeadQuoteItemId,
            List<QuoteCell> cells
    ) {}

    public record QuoteCell(
            Long quoteItemId,
            Long supplierId,
            String supplierName,
            BigDecimal unitPrice,
            BigDecimal gstPercent,
            BigDecimal lineTaxAmount,
            BigDecimal freightOrOtherCharges,
            BigDecimal landedTotal,
            Integer leadTimeDays,
            boolean lowestCost,
            boolean fastestLead,
            boolean awarded,
            Long purchaseOrderId
    ) {}
}
