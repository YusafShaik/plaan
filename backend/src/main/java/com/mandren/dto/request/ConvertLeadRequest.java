package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

public record ConvertLeadRequest(
    @NotNull(message = "Conversion mode is required")
    ConversionMode mode,

    Long existingCustomerId,

    @Size(max = 150, message = "Customer name cannot exceed 150 characters")
    String customerName,

    @Size(max = 100, message = "Contact person cannot exceed 100 characters")
    String contactPerson,

    @Size(max = 30, message = "Phone cannot exceed 30 characters")
    String phone,

    @Size(max = 100, message = "Email cannot exceed 100 characters")
    String email,

    @Size(max = 50, message = "Tax ID cannot exceed 50 characters")
    String taxId,

    @Size(max = 500, message = "Billing address cannot exceed 500 characters")
    String billingAddress,

    @Size(max = 500, message = "Shipping address cannot exceed 500 characters")
    String shippingAddress,

    boolean createSalesOrder,

    Long dispatchWarehouseId,

    LocalDate orderDate,

    LocalDate expectedDeliveryDate,

    @Size(max = 1000, message = "Sales order notes cannot exceed 1000 characters")
    String salesOrderNotes,

    @Valid
    List<SalesOrderItemRequest> salesOrderItems,

    Long version
) {
    public enum ConversionMode {
        CREATE_NEW,
        LINK_EXISTING
    }
}
