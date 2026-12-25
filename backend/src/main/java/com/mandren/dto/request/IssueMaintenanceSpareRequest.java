package com.mandren.dto.request;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record IssueMaintenanceSpareRequest(
        @NotNull UUID requestId,
        @NotNull @Positive Long itemId,
        @NotNull @Positive Long warehouseId,
        @Positive Long binId,
        @NotNull @DecimalMin("0.001") @Digits(integer = 9, fraction = 3) BigDecimal quantity,
        @Size(max = 60) String lotCode,
        List<@NotBlank @Size(max = 100) String> serialNumbers
) {}
