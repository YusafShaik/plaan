package com.mandren.dto.response;

import com.mandren.entity.SupplierRfqStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record SupplierRfqResponse(
        Long id,
        String rfqNumber,
        Long requisitionId,
        String prNumber,
        String title,
        LocalDate issueDate,
        LocalDate responseDeadline,
        String notes,
        SupplierRfqStatus status,
        List<InvitedVendor> vendors,
        List<SupplierQuoteResponse> quotes,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
    public record InvitedVendor(
            Long supplierId,
            String supplierCode,
            String supplierName,
            String status,
            LocalDateTime sentAt
    ) {}

    public record SupplierQuoteResponse(
            Long id,
            Long supplierId,
            String supplierCode,
            String supplierName,
            String quoteNumber,
            LocalDate quoteDate,
            LocalDate validUntil,
            String paymentTerms,
            String remarks,
            BigDecimal totalLandedCost,
            String status,
            List<QuoteItemLine> items
    ) {}

    public record QuoteItemLine(
            Long id,
            Long itemId,
            String itemCode,
            String itemName,
            Long requisitionItemId,
            BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal gstPercent,
            BigDecimal freightOrOtherCharges,
            BigDecimal lineSubtotal,
            BigDecimal lineTaxAmount,
            BigDecimal landedTotal,
            Integer leadTimeDays,
            String remarks,
            boolean awarded,
            Long purchaseOrderId
    ) {}
}
