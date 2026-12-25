package com.mandren.dto.response;

import com.mandren.entity.LeadSource;
import com.mandren.entity.LeadStage;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public record LeadResponse(
    Long id,
    String leadCode,
    String companyName,
    String contactPerson,
    String phone,
    String email,
    String taxId,
    String billingAddress,
    String shippingAddress,
    LeadStage stage,
    LeadSource source,
    Long ownerId,
    String ownerName,
    BigDecimal estimatedValue,
    String currency,
    LocalDate expectedCloseDate,
    LocalDate nextFollowUpDate,
    String nextActionNote,
    String notes,
    String lostReason,
    String lostNotes,
    Long convertedCustomerId,
    String convertedCustomerCode,
    String convertedCustomerName,
    Long convertedSalesOrderId,
    String convertedSalesOrderNumber,
    LocalDateTime convertedAt,
    int itemsCount,
    List<LeadItemResponse> items,
    List<LeadActivityResponse> activities,
    Map<String, Object> customFields,
    Long version,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
