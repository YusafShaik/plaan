package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import com.mandren.entity.SalesInvoiceStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record CreateSalesInvoiceRequest(
    String invoiceNumber,
    @NotNull(message = "Invoice date is required")
    LocalDate invoiceDate,
    LocalDate paymentDueDate,
    @NotNull(message = "Dispatch order ID is required")
    Long dispatchOrderId,
    @DecimalMin(value = "0.00", message = "Tax amount cannot be negative")
    BigDecimal taxAmount,
    String notes,
    SalesInvoiceStatus status,
    @Valid
    List<SalesInvoiceItemRequest> items
) {
    public CreateSalesInvoiceRequest(
            String invoiceNumber,
            LocalDate invoiceDate,
            LocalDate paymentDueDate,
            Long dispatchOrderId,
            BigDecimal taxAmount,
            String notes,
            SalesInvoiceStatus status) {
        this(invoiceNumber, invoiceDate, paymentDueDate, dispatchOrderId, taxAmount, notes, status, null);
    }
}
