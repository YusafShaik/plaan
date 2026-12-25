package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import com.mandren.entity.LeadSource;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record SaveLeadRequest(
    @Size(max = 50, message = "Lead code cannot exceed 50 characters")
    String leadCode,

    @NotBlank(message = "Company name is required")
    @Size(max = 150, message = "Company name cannot exceed 150 characters")
    String companyName,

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

    LeadSource source,

    Long ownerId,

    @DecimalMin(value = "0.00", message = "Estimated value cannot be negative")
    BigDecimal estimatedValue,

    LocalDate expectedCloseDate,

    LocalDate nextFollowUpDate,

    @Size(max = 500, message = "Next action note cannot exceed 500 characters")
    String nextActionNote,

    @Size(max = 1000, message = "Notes cannot exceed 1000 characters")
    String notes,

    @Valid
    List<LeadItemRequest> items,

    Long version,

    Map<String, Object> customFields
) {
    public SaveLeadRequest(
            String leadCode, String companyName, String contactPerson, String phone, String email,
            String taxId, String billingAddress, String shippingAddress, LeadSource source,
            Long ownerId, BigDecimal estimatedValue, LocalDate expectedCloseDate, LocalDate nextFollowUpDate,
            String nextActionNote, String notes, List<LeadItemRequest> items, Long version) {
        this(leadCode, companyName, contactPerson, phone, email, taxId, billingAddress, shippingAddress,
                source, ownerId, estimatedValue, expectedCloseDate, nextFollowUpDate, nextActionNote,
                notes, items, version, null);
    }
}
