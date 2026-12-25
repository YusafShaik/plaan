package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.util.List;

public record CreateRfqRequest(
        @NotNull Long requisitionId,
        @NotBlank String title,
        LocalDate responseDeadline,
        String notes,
        @NotEmpty(message = "At least one supplier must be invited")
        List<Long> supplierIds
) {}
