package com.mandren.dto.response;

import com.mandren.entity.SalesCreditNoteStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record SalesCreditNoteResponse(
    Long id,
    String creditNoteNumber,
    LocalDate creditNoteDate,
    Long salesInvoiceId,
    String invoiceNumber,
    Long customerId,
    String customerCode,
    String customerName,
    BigDecimal invoiceTotal,
    BigDecimal previouslyCredited,
    BigDecimal outstandingAmount,
    BigDecimal subtotal,
    BigDecimal discountAmount,
    BigDecimal taxAmount,
    BigDecimal cgstAmount,
    BigDecimal sgstAmount,
    BigDecimal igstAmount,
    String gstMode,
    List<HsnTaxSummaryResponse> hsnSummary,
    BigDecimal amount,
    boolean receiveStock,
    Long warehouseId,
    String warehouseCode,
    String warehouseName,
    String reason,
    String notes,
    SalesCreditNoteStatus status,
    List<SalesCreditNoteItemResponse> items,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
