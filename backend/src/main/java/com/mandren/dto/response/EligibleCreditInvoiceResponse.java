package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record EligibleCreditInvoiceResponse(
    Long id,
    String invoiceNumber,
    LocalDate invoiceDate,
    Long customerId,
    String customerCode,
    String customerName,
    BigDecimal totalAmount,
    BigDecimal receivedAmount,
    BigDecimal outstandingAmount,
    Long defaultWarehouseId,
    String defaultWarehouseCode,
    String defaultWarehouseName,
    List<EligibleCreditInvoiceItemResponse> items
) {}
