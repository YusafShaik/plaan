package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record CreateEcoRequest(
        @NotNull Long itemId,
        Long fromBomId,
        @NotNull Long toBomId,
        @NotBlank String reason,
        String changeSummary,
        String impactNotes,
        LocalDate effectiveDate
) {}
