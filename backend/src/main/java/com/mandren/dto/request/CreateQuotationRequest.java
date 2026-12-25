package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import com.mandren.entity.QuotationStatus;

import java.time.LocalDate;
import java.util.List;

public record CreateQuotationRequest(
        String quoteNumber,

        @NotNull(message = "Customer is required")
        Long customerId,

        Long dispatchWarehouseId,

        @NotNull(message = "Quote date is required")
        LocalDate quoteDate,

        LocalDate validUntil,
        String customerReference,
        String billingAddress,
        String shippingAddress,
        String paymentTerms,
        String notes,
        QuotationStatus status,

        @NotEmpty(message = "At least one item is required in the quotation")
        @Valid
        List<QuotationItemRequest> items
) {}
