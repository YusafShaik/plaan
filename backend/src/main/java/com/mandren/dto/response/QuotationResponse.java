package com.mandren.dto.response;

import com.mandren.entity.QuotationStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record QuotationResponse(
        Long id,
        String quoteNumber,
        Integer revisionNumber,
        Long parentQuotationId,
        Long customerId,
        String customerCode,
        String customerName,
        Long dispatchWarehouseId,
        String dispatchWarehouseCode,
        String dispatchWarehouseName,
        LocalDate quoteDate,
        LocalDate validUntil,
        String customerReference,
        String billingAddress,
        String shippingAddress,
        String paymentTerms,
        String notes,
        QuotationStatus status,
        BigDecimal subtotal,
        BigDecimal discountAmount,
        BigDecimal taxAmount,
        BigDecimal cgstAmount,
        BigDecimal sgstAmount,
        BigDecimal igstAmount,
        String gstMode,
        List<HsnTaxSummaryResponse> hsnSummary,
        BigDecimal totalAmount,
        String currency,
        Long convertedSalesOrderId,
        String convertedSalesOrderNumber,
        int itemsCount,
        List<QuotationItemResponse> items,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {}
