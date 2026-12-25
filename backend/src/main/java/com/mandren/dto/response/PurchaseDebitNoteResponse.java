package com.mandren.dto.response;

import com.mandren.entity.PurchaseDebitNoteStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record PurchaseDebitNoteResponse(
        Long id,
        String debitNoteNumber,
        LocalDate debitNoteDate,
        Long supplierId,
        String supplierCode,
        String supplierName,
        Long purchaseInvoiceId,
        String purchaseInvoiceNumber,
        Long goodsReceiptId,
        Long incomingInspectionId,
        Long warehouseId,
        String warehouseName,
        String reason,
        String notes,
        BigDecimal subtotal,
        BigDecimal taxAmount,
        BigDecimal cgstAmount,
        BigDecimal sgstAmount,
        BigDecimal igstAmount,
        String gstMode,
        List<HsnTaxSummaryResponse> hsnSummary,
        BigDecimal totalAmount,
        PurchaseDebitNoteStatus status,
        List<Line> items,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
    public record Line(
            Long id,
            Long itemId,
            String itemCode,
            String itemName,
            String hsnCode,
            BigDecimal quantity,
            BigDecimal unitPrice,
            String unitOfMeasure,
            BigDecimal taxableAmount,
            BigDecimal gstPercent,
            BigDecimal taxAmount,
            BigDecimal lineTotal
    ) {}
}
