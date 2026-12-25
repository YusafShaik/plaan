package com.mandren.dto.response;

import com.mandren.entity.JournalEntryStatus;
import com.mandren.entity.JournalSourceType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record JournalEntryResponse(
        Long id,
        String entryNumber,
        LocalDate entryDate,
        JournalSourceType sourceType,
        Long sourceId,
        String sourceRefNumber,
        String voucherType,
        String narration,
        BigDecimal totalDebit,
        BigDecimal totalCredit,
        JournalEntryStatus status,
        String postedBy,
        List<Line> lines,
        LocalDateTime createdAt
) {
    public record Line(
            Long id,
            Long glAccountId,
            String accountCode,
            String accountName,
            BigDecimal debitAmount,
            BigDecimal creditAmount,
            String partyType,
            Long partyId,
            String partyName,
            String costCenter,
            String memo
    ) {}
}
