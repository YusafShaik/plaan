package com.mandren.dto.response;

import com.mandren.entity.GlAccountType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record AccountLedgerResponse(
        Long accountId,
        String accountCode,
        String accountName,
        GlAccountType accountType,
        LocalDate fromDate,
        LocalDate toDate,
        BigDecimal totalDebit,
        BigDecimal totalCredit,
        BigDecimal closingBalance,
        List<EntryRow> entries
) {
    public record EntryRow(
            Long journalEntryId,
            String entryNumber,
            LocalDate entryDate,
            String voucherType,
            String sourceRefNumber,
            String narration,
            String partyName,
            BigDecimal debitAmount,
            BigDecimal creditAmount,
            BigDecimal runningBalance
    ) {}
}
