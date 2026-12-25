package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record CreateManualJournalRequest(
        @NotNull LocalDate entryDate,
        String narration,
        @NotEmpty @Valid List<Line> lines
) {
    public record Line(
            @NotNull Long glAccountId,
            @DecimalMin("0.00") BigDecimal debitAmount,
            @DecimalMin("0.00") BigDecimal creditAmount,
            String partyType,
            Long partyId,
            String partyName,
            String costCenter,
            String memo
    ) {}
}
