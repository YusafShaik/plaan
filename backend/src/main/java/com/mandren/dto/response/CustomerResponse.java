package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;

public record CustomerResponse(
    Long id,
    String customerCode,
    String name,
    String contactPerson,
    String phone,
    String email,
    String billingAddress,
    String shippingAddress,
    String taxId,
    boolean active,
    BigDecimal creditLimit,
    Integer creditDays,
    BigDecimal interestRatePercent,
    Integer graceDays,
    String creditEnforcement,
    Long priceListId,
    String priceListCode,
    String priceListName,
    Long parentCustomerId,
    String parentCustomerCode,
    String parentCustomerName,
    String territory,
    Map<String, Object> customFields,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
