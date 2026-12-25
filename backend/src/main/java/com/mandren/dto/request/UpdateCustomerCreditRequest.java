package com.mandren.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;

import java.math.BigDecimal;

public record UpdateCustomerCreditRequest(
    @DecimalMin(value = "0.00", message = "Credit limit cannot be negative")
    BigDecimal creditLimit,

    @Min(value = 0, message = "Credit days cannot be negative")
    Integer creditDays,

    @DecimalMin(value = "0.00", message = "Interest rate cannot be negative")
    BigDecimal interestRatePercent,

    @Min(value = 0, message = "Grace days cannot be negative")
    Integer graceDays,

    String creditEnforcement
) {}
