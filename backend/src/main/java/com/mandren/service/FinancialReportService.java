package com.mandren.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.response.AccountLedgerResponse;
import com.mandren.dto.response.BalanceSheetResponse;
import com.mandren.dto.response.ProfitAndLossResponse;
import com.mandren.dto.response.TrialBalanceResponse;
import com.mandren.entity.GlAccount;
import com.mandren.entity.GlAccountType;
import com.mandren.entity.JournalLine;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.GlAccountRepository;
import com.mandren.repository.JournalLineRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
public class FinancialReportService {

    private final GlAccountRepository accountRepository;
    private final JournalLineRepository lineRepository;
    private final AccountingPostingService accountingPostingService;

    private record DrCr(BigDecimal debit, BigDecimal credit) {}

    @Transactional
    public TrialBalanceResponse getTrialBalance(Long orgId, LocalDate from, LocalDate to) {
        requireOrg(orgId);
        accountingPostingService.ensureDefaultCoa(orgId);
        LocalDate effFrom = from != null ? from : LocalDate.now().withDayOfMonth(1);
        LocalDate effTo = to != null ? to : LocalDate.now();

        Map<Long, DrCr> totals = toMap(lineRepository.sumByAccountBetween(orgId, effFrom, effTo));
        List<GlAccount> accounts = accountRepository.findByOrganizationIdOrderByAccountCodeAsc(orgId);

        List<TrialBalanceResponse.Row> rows = new ArrayList<>();
        BigDecimal grandDr = BigDecimal.ZERO;
        BigDecimal grandCr = BigDecimal.ZERO;

        for (GlAccount a : accounts) {
            DrCr d = totals.getOrDefault(a.getId(), new DrCr(BigDecimal.ZERO, BigDecimal.ZERO));
            if (d.debit().compareTo(BigDecimal.ZERO) == 0 && d.credit().compareTo(BigDecimal.ZERO) == 0) {
                continue;
            }
            BigDecimal net = d.debit().subtract(d.credit()).setScale(2, RoundingMode.HALF_UP);
            rows.add(new TrialBalanceResponse.Row(a.getId(), a.getAccountCode(), a.getName(), a.getAccountType(),
                    d.debit(), d.credit(), net));
            grandDr = grandDr.add(d.debit());
            grandCr = grandCr.add(d.credit());
        }
        BigDecimal diff = grandDr.subtract(grandCr).setScale(2, RoundingMode.HALF_UP);
        return new TrialBalanceResponse(effFrom, effTo, rows,
                grandDr.setScale(2, RoundingMode.HALF_UP),
                grandCr.setScale(2, RoundingMode.HALF_UP),
                diff);
    }

    @Transactional
    public ProfitAndLossResponse getProfitAndLoss(Long orgId, LocalDate from, LocalDate to) {
        requireOrg(orgId);
        accountingPostingService.ensureDefaultCoa(orgId);
        LocalDate effFrom = from != null ? from : LocalDate.now().withDayOfYear(1);
        LocalDate effTo = to != null ? to : LocalDate.now();

        Map<Long, DrCr> totals = toMap(lineRepository.sumByAccountBetween(orgId, effFrom, effTo));
        List<GlAccount> accounts = accountRepository.findByOrganizationIdOrderByAccountCodeAsc(orgId);

        List<ProfitAndLossResponse.AccountLine> revenue = new ArrayList<>();
        List<ProfitAndLossResponse.AccountLine> cogs = new ArrayList<>();
        List<ProfitAndLossResponse.AccountLine> opex = new ArrayList<>();

        BigDecimal sumRev = BigDecimal.ZERO;
        BigDecimal sumCogs = BigDecimal.ZERO;
        BigDecimal sumOpex = BigDecimal.ZERO;

        for (GlAccount a : accounts) {
            DrCr d = totals.getOrDefault(a.getId(), new DrCr(BigDecimal.ZERO, BigDecimal.ZERO));
            if (d.debit().compareTo(BigDecimal.ZERO) == 0 && d.credit().compareTo(BigDecimal.ZERO) == 0) {
                continue;
            }
            if (a.getAccountType() == GlAccountType.REVENUE) {
                BigDecimal amt = d.credit().subtract(d.debit()).setScale(2, RoundingMode.HALF_UP);
                revenue.add(new ProfitAndLossResponse.AccountLine(a.getId(), a.getAccountCode(), a.getName(), amt));
                sumRev = sumRev.add(amt);
            } else if (a.getAccountType() == GlAccountType.EXPENSE) {
                BigDecimal amt = d.debit().subtract(d.credit()).setScale(2, RoundingMode.HALF_UP);
                if ("COGS".equalsIgnoreCase(a.getSystemCode()) || "COGS".equalsIgnoreCase(a.getSubType())) {
                    cogs.add(new ProfitAndLossResponse.AccountLine(a.getId(), a.getAccountCode(), a.getName(), amt));
                    sumCogs = sumCogs.add(amt);
                } else {
                    opex.add(new ProfitAndLossResponse.AccountLine(a.getId(), a.getAccountCode(), a.getName(), amt));
                    sumOpex = sumOpex.add(amt);
                }
            }
        }
        BigDecimal grossProfit = sumRev.subtract(sumCogs).setScale(2, RoundingMode.HALF_UP);
        BigDecimal netProfit = grossProfit.subtract(sumOpex).setScale(2, RoundingMode.HALF_UP);
        return new ProfitAndLossResponse(effFrom, effTo, revenue, cogs, opex,
                sumRev.setScale(2, RoundingMode.HALF_UP),
                sumCogs.setScale(2, RoundingMode.HALF_UP),
                grossProfit,
                sumOpex.setScale(2, RoundingMode.HALF_UP),
                netProfit);
    }

    @Transactional
    public BalanceSheetResponse getBalanceSheet(Long orgId, LocalDate asOf) {
        requireOrg(orgId);
        accountingPostingService.ensureDefaultCoa(orgId);
        LocalDate effAsOf = asOf != null ? asOf : LocalDate.now();

        Map<Long, DrCr> totals = toMap(lineRepository.sumByAccountAsOf(orgId, effAsOf));
        List<GlAccount> accounts = accountRepository.findByOrganizationIdOrderByAccountCodeAsc(orgId);

        List<BalanceSheetResponse.AccountLine> assets = new ArrayList<>();
        List<BalanceSheetResponse.AccountLine> liabilities = new ArrayList<>();
        List<BalanceSheetResponse.AccountLine> equity = new ArrayList<>();

        BigDecimal sumAssets = BigDecimal.ZERO;
        BigDecimal sumLiabilities = BigDecimal.ZERO;
        BigDecimal sumEquity = BigDecimal.ZERO;
        BigDecimal netProfit = BigDecimal.ZERO;

        for (GlAccount a : accounts) {
            DrCr d = totals.getOrDefault(a.getId(), new DrCr(BigDecimal.ZERO, BigDecimal.ZERO));
            switch (a.getAccountType()) {
                case ASSET -> {
                    BigDecimal bal = d.debit().subtract(d.credit()).setScale(2, RoundingMode.HALF_UP);
                    if (bal.compareTo(BigDecimal.ZERO) != 0) {
                        assets.add(new BalanceSheetResponse.AccountLine(a.getId(), a.getAccountCode(), a.getName(), bal));
                        sumAssets = sumAssets.add(bal);
                    }
                }
                case LIABILITY -> {
                    BigDecimal bal = d.credit().subtract(d.debit()).setScale(2, RoundingMode.HALF_UP);
                    if (bal.compareTo(BigDecimal.ZERO) != 0) {
                        liabilities.add(new BalanceSheetResponse.AccountLine(a.getId(), a.getAccountCode(), a.getName(), bal));
                        sumLiabilities = sumLiabilities.add(bal);
                    }
                }
                case EQUITY -> {
                    BigDecimal bal = d.credit().subtract(d.debit()).setScale(2, RoundingMode.HALF_UP);
                    if (bal.compareTo(BigDecimal.ZERO) != 0) {
                        equity.add(new BalanceSheetResponse.AccountLine(a.getId(), a.getAccountCode(), a.getName(), bal));
                        sumEquity = sumEquity.add(bal);
                    }
                }
                case REVENUE -> netProfit = netProfit.add(d.credit().subtract(d.debit()));
                case EXPENSE -> netProfit = netProfit.subtract(d.debit().subtract(d.credit()));
            }
        }
        BigDecimal scaledProfit = netProfit.setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalEquity = sumEquity.add(scaledProfit).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalLAndE = sumLiabilities.add(totalEquity).setScale(2, RoundingMode.HALF_UP);

        return new BalanceSheetResponse(effAsOf, assets, liabilities, equity, scaledProfit,
                sumAssets.setScale(2, RoundingMode.HALF_UP),
                sumLiabilities.setScale(2, RoundingMode.HALF_UP),
                totalEquity,
                totalLAndE);
    }

    @Transactional
    public AccountLedgerResponse getAccountLedger(Long orgId, Long accountId, LocalDate from, LocalDate to) {
        requireOrg(orgId);
        GlAccount account = accountRepository.findByIdAndOrganizationId(accountId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("GL account not found with id: " + accountId));
        LocalDate effFrom = from != null ? from : LocalDate.now().withDayOfYear(1);
        LocalDate effTo = to != null ? to : LocalDate.now();

        List<JournalLine> lines = lineRepository.findLedgerLines(orgId, accountId, effFrom, effTo);
        List<AccountLedgerResponse.EntryRow> rows = new ArrayList<>();
        boolean creditNormal = account.getAccountType() == GlAccountType.LIABILITY
                || account.getAccountType() == GlAccountType.EQUITY
                || account.getAccountType() == GlAccountType.REVENUE;

        BigDecimal running = BigDecimal.ZERO;
        BigDecimal sumDr = BigDecimal.ZERO;
        BigDecimal sumCr = BigDecimal.ZERO;
        for (JournalLine l : lines) {
            BigDecimal dr = l.getDebitAmount().setScale(2, RoundingMode.HALF_UP);
            BigDecimal cr = l.getCreditAmount().setScale(2, RoundingMode.HALF_UP);
            sumDr = sumDr.add(dr);
            sumCr = sumCr.add(cr);
            running = creditNormal ? running.add(cr).subtract(dr) : running.add(dr).subtract(cr);
            rows.add(new AccountLedgerResponse.EntryRow(
                    l.getJournalEntry().getId(),
                    l.getJournalEntry().getEntryNumber(),
                    l.getJournalEntry().getEntryDate(),
                    l.getJournalEntry().getVoucherType(),
                    l.getJournalEntry().getSourceRefNumber(),
                    l.getMemo() != null ? l.getMemo() : l.getJournalEntry().getNarration(),
                    l.getPartyName(),
                    dr, cr, running.setScale(2, RoundingMode.HALF_UP)));
        }
        return new AccountLedgerResponse(
                account.getId(), account.getAccountCode(), account.getName(), account.getAccountType(),
                effFrom, effTo, sumDr.setScale(2, RoundingMode.HALF_UP), sumCr.setScale(2, RoundingMode.HALF_UP),
                running.setScale(2, RoundingMode.HALF_UP), rows);
    }

    private Map<Long, DrCr> toMap(List<Object[]> raw) {
        Map<Long, DrCr> map = new HashMap<>();
        for (Object[] r : raw) {
            Long id = ((Number) r[0]).longValue();
            BigDecimal dr = ((BigDecimal) r[1]).setScale(2, RoundingMode.HALF_UP);
            BigDecimal cr = ((BigDecimal) r[2]).setScale(2, RoundingMode.HALF_UP);
            map.put(id, new DrCr(dr, cr));
        }
        return map;
    }

    private static void requireOrg(Long orgId) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
    }
}
