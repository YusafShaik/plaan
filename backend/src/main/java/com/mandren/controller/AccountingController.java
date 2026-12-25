package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.CreateGlAccountRequest;
import com.mandren.dto.request.CreateManualJournalRequest;
import com.mandren.dto.response.*;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.AccountingPostingService;
import com.mandren.service.FinancialReportService;
import com.mandren.service.TallyExportService;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/accounting")
@RequiredArgsConstructor
public class AccountingController {

    private final AccountingPostingService accountingService;
    private final FinancialReportService reportService;
    private final TallyExportService tallyExportService;

    @GetMapping("/accounts")
    @PreAuthorize("hasAuthority('FINANCE_VIEW')")
    public ResponseEntity<ApiResponse<List<GlAccountResponse>>> getAccounts(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                accountingService.getChartOfAccounts(userDetails.getOrganizationId())));
    }

    @PostMapping("/accounts")
    @PreAuthorize("hasAuthority('INVOICE_POST')")
    public ResponseEntity<ApiResponse<GlAccountResponse>> createAccount(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateGlAccountRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(
                "GL account created",
                accountingService.createAccount(userDetails.getOrganizationId(), req)));
    }

    @GetMapping("/accounts/{accountId}/ledger")
    @PreAuthorize("hasAuthority('FINANCE_VIEW')")
    public ResponseEntity<ApiResponse<AccountLedgerResponse>> getAccountLedger(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long accountId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(ApiResponse.success(
                reportService.getAccountLedger(userDetails.getOrganizationId(), accountId, from, to)));
    }

    @GetMapping("/journals")
    @PreAuthorize("hasAuthority('FINANCE_VIEW')")
    public ResponseEntity<ApiResponse<List<JournalEntryResponse>>> getJournals(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(ApiResponse.success(
                accountingService.getJournalEntries(userDetails.getOrganizationId(), from, to)));
    }

    @PostMapping("/journals")
    @PreAuthorize("hasAuthority('INVOICE_POST')")
    public ResponseEntity<ApiResponse<JournalEntryResponse>> createJournal(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateManualJournalRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(
                "Journal entry posted",
                accountingService.createManualJournal(
                        userDetails.getOrganizationId(), req, userDetails.getUsername())));
    }

    @GetMapping("/reports/trial-balance")
    @PreAuthorize("hasAuthority('FINANCE_VIEW')")
    public ResponseEntity<ApiResponse<TrialBalanceResponse>> trialBalance(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(ApiResponse.success(
                reportService.getTrialBalance(userDetails.getOrganizationId(), from, to)));
    }

    @GetMapping("/reports/profit-loss")
    @PreAuthorize("hasAuthority('FINANCE_VIEW')")
    public ResponseEntity<ApiResponse<ProfitAndLossResponse>> profitAndLoss(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(ApiResponse.success(
                reportService.getProfitAndLoss(userDetails.getOrganizationId(), from, to)));
    }

    @GetMapping("/reports/balance-sheet")
    @PreAuthorize("hasAuthority('FINANCE_VIEW')")
    public ResponseEntity<ApiResponse<BalanceSheetResponse>> balanceSheet(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf) {
        return ResponseEntity.ok(ApiResponse.success(
                reportService.getBalanceSheet(userDetails.getOrganizationId(), asOf)));
    }

    @GetMapping(value = "/tally-xml", produces = MediaType.APPLICATION_XML_VALUE)
    @PreAuthorize("hasAuthority('FINANCE_VIEW')")
    public ResponseEntity<byte[]> exportTallyXml(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        String xml = tallyExportService.exportVouchersXml(userDetails.getOrganizationId(), from, to);
        byte[] bytes = xml.getBytes(StandardCharsets.UTF_8);
        String filename = "mandren-tally-vouchers-" + LocalDate.now() + ".xml";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.APPLICATION_XML)
                .contentLength(bytes.length)
                .body(bytes);
    }
}
