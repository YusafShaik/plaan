package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.Map;

public record CreateCustomerRequest(
    @Size(max = 50, message = "Customer code cannot exceed 50 characters")
    String customerCode,

    @NotBlank(message = "Customer name is required")
    @Size(max = 150, message = "Customer name cannot exceed 150 characters")
    String name,

    @Size(max = 100, message = "Contact person cannot exceed 100 characters")
    String contactPerson,

    @NotBlank(message = "Mobile number is required")
    @Size(max = 30, message = "Phone number cannot exceed 30 characters")
    String phone,

    @Size(max = 100, message = "Email cannot exceed 100 characters")
    String email,

    @Size(max = 500, message = "Billing address cannot exceed 500 characters")
    String billingAddress,

    @Size(max = 500, message = "Shipping address cannot exceed 500 characters")
    String shippingAddress,

    @Size(max = 50, message = "GSTIN / Tax ID cannot exceed 50 characters")
    String taxId,

    Boolean active,

    BigDecimal creditLimit,
    Integer creditDays,
    BigDecimal interestRatePercent,
    Integer graceDays,
    String creditEnforcement,
    Long priceListId,
    Long parentCustomerId,
    @Size(max = 100, message = "Territory cannot exceed 100 characters")
    String territory,
    Map<String, Object> customFields
) {
    public CreateCustomerRequest(
            String customerCode, String name, String contactPerson, String phone, String email,
            String billingAddress, String shippingAddress, String taxId, Boolean active) {
        this(customerCode, name, contactPerson, phone, email, billingAddress, shippingAddress, taxId, active,
                null, null, null, null, null, null, null, null, null);
    }
}
