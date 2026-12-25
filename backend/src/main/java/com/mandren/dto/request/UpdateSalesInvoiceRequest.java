package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import com.mandren.entity.SalesInvoiceStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record UpdateSalesInvoiceRequest(
    @NotNull(message = "Invoice date is required")
    LocalDate invoiceDate,
    LocalDate paymentDueDate,
    @DecimalMin(value = "0.00", message = "Tax amount cannot be negative")
    BigDecimal taxAmount,
    String notes,
    SalesInvoiceStatus status,
    @Valid
    List<SalesInvoiceItemRequest> items
) {
    public UpdateSalesInvoiceRequest(
            LocalDate invoiceDate,
            LocalDate paymentDueDate,
            BigDecimal taxAmount,
            String notes,
            SalesInvoiceStatus status) {
        this(invoiceDate, paymentDueDate, taxAmount, notes, status, null);
    }
}
