package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateGlAccountRequest;
import com.mandren.dto.request.CreateManualJournalRequest;
import com.mandren.dto.response.GlAccountResponse;
import com.mandren.dto.response.JournalEntryResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.GlAccountRepository;
import com.mandren.repository.JournalEntryRepository;
import com.mandren.repository.OrganizationRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class AccountingPostingService {

    private static final String JV_PREFIX = "JV-";

    private final GlAccountRepository accountRepository;
    private final JournalEntryRepository journalRepository;
    private final OrganizationRepository organizationRepository;

    private record SeedAccount(
            String code, String name, GlAccountType type, String subType, String systemCode, String tallyName) {}

    private static final List<SeedAccount> DEFAULT_COA = List.of(
            new SeedAccount("1000", "Cash on Hand", GlAccountType.ASSET, "CASH_BANK", "CASH", "Cash"),
            new SeedAccount("1010", "Bank Account", GlAccountType.ASSET, "CASH_BANK", "BANK", "Bank Account"),
            new SeedAccount("1100", "Accounts Receivable", GlAccountType.ASSET, "RECEIVABLE", "AR", "Sundry Debtors"),
            new SeedAccount("1200", "Inventory Asset", GlAccountType.ASSET, "INVENTORY", "INVENTORY", "Inventory"),
            new SeedAccount("1210", "Work-in-Progress (WIP)", GlAccountType.ASSET, "WIP", "WIP", "Work in Progress"),
            new SeedAccount("1310", "Input CGST", GlAccountType.ASSET, "TAX_INPUT", "CGST_INPUT", "Input CGST"),
            new SeedAccount("1320", "Input SGST", GlAccountType.ASSET, "TAX_INPUT", "SGST_INPUT", "Input SGST"),
            new SeedAccount("1330", "Input IGST", GlAccountType.ASSET, "TAX_INPUT", "IGST_INPUT", "Input IGST"),
            new SeedAccount("2000", "Accounts Payable", GlAccountType.LIABILITY, "PAYABLE", "AP", "Sundry Creditors"),
            new SeedAccount("2010", "GRN Clearing (Unbilled Purchases)", GlAccountType.LIABILITY, "GRNI", "GRNI", "GRN Clearing"),
            new SeedAccount("2110", "Output CGST", GlAccountType.LIABILITY, "TAX_OUTPUT", "CGST_OUTPUT", "Output CGST"),
            new SeedAccount("2120", "Output SGST", GlAccountType.LIABILITY, "TAX_OUTPUT", "SGST_OUTPUT", "Output SGST"),
            new SeedAccount("2130", "Output IGST", GlAccountType.LIABILITY, "TAX_OUTPUT", "IGST_OUTPUT", "Output IGST"),
            new SeedAccount("3000", "Owner's Capital", GlAccountType.EQUITY, "EQUITY_CAPITAL", "EQUITY_CAPITAL", "Capital Account"),
            new SeedAccount("3100", "Retained Earnings", GlAccountType.EQUITY, "RETAINED_EARNINGS", "RETAINED_EARNINGS", "Retained Earnings"),
            new SeedAccount("4000", "Sales Revenue", GlAccountType.REVENUE, "SALES", "SALES", "Sales Account"),
            new SeedAccount("4100", "Sales Returns & Allowances", GlAccountType.REVENUE, "SALES_RETURNS", "SALES_RETURNS", "Sales Returns"),
            new SeedAccount("5000", "Cost of Goods Sold (COGS)", GlAccountType.EXPENSE, "COGS", "COGS", "Cost of Goods Sold"),
            new SeedAccount("5100", "Purchases & Direct Variances", GlAccountType.EXPENSE, "PURCHASES", "PURCHASES", "Purchase Account"),
            new SeedAccount("5200", "Operating & Admin Expenses", GlAccountType.EXPENSE, "OPEX", "OPEX_GENERAL", "Operating Expenses")
    );

    @Transactional
    public void ensureDefaultCoa(Long orgId) {
        requireOrg(orgId);
        if (accountRepository.countByOrganizationId(orgId) > 0) {
            return;
        }
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        List<GlAccount> seeds = DEFAULT_COA.stream()
                .map(s -> GlAccount.builder()
                        .organization(org)
                        .accountCode(s.code())
                        .name(s.name())
                        .accountType(s.type())
                        .subType(s.subType())
                        .systemCode(s.systemCode())
                        .tallyLedgerName(s.tallyName())
                        .active(true)
                        .build())
                .toList();
        accountRepository.saveAll(seeds);
    }

    @Transactional
    public List<GlAccountResponse> getChartOfAccounts(Long orgId) {
        ensureDefaultCoa(orgId);
        return accountRepository.findByOrganizationIdOrderByAccountCodeAsc(orgId).stream()
                .map(this::mapAccount)
                .toList();
    }

    @Transactional
    public GlAccountResponse createAccount(Long orgId, CreateGlAccountRequest req) {
        ensureDefaultCoa(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        String code = req.accountCode().trim();
        if (accountRepository.existsByOrganizationIdAndAccountCodeIgnoreCase(orgId, code)) {
            throw new IllegalArgumentException("Account code '" + code + "' already exists");
        }
        GlAccount parent = null;
        if (req.parentId() != null) {
            parent = accountRepository.findByIdAndOrganizationId(req.parentId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Parent GL account not found"));
        }
        GlAccount saved = accountRepository.save(GlAccount.builder()
                .organization(org)
                .accountCode(code)
                .name(req.name().trim())
                .accountType(req.accountType())
                .subType(req.subType())
                .parent(parent)
                .tallyLedgerName(req.tallyLedgerName() != null && !req.tallyLedgerName().isBlank()
                        ? req.tallyLedgerName().trim() : req.name().trim())
                .active(true)
                .build());
        return mapAccount(saved);
    }

    @Transactional(readOnly = true)
    public List<JournalEntryResponse> getJournalEntries(Long orgId, LocalDate from, LocalDate to) {
        requireOrg(orgId);
        List<JournalEntry> entries = (from != null && to != null)
                ? journalRepository.findByOrganizationIdAndEntryDateBetweenOrderByEntryDateDescIdDesc(orgId, from, to)
                : journalRepository.findByOrganizationIdOrderByEntryDateDescIdDesc(orgId);
        return entries.stream().map(this::mapEntry).toList();
    }

    @Transactional
    public JournalEntryResponse createManualJournal(Long orgId, CreateManualJournalRequest req, String postedBy) {
        ensureDefaultCoa(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        if (req.lines() == null || req.lines().size() < 2) {
            throw new IllegalArgumentException("Journal entry must have at least two lines.");
        }
        Map<Long, GlAccount> acctMap = accountRepository.findByOrganizationIdOrderByAccountCodeAsc(orgId).stream()
                .collect(Collectors.toMap(GlAccount::getId, Function.identity()));

        List<LineSpec> specs = new ArrayList<>();
        for (CreateManualJournalRequest.Line l : req.lines()) {
            GlAccount acct = acctMap.get(l.glAccountId());
            if (acct == null) {
                throw new ResourceNotFoundException("GL account not found with id: " + l.glAccountId());
            }
            BigDecimal dr = scaled(l.debitAmount());
            BigDecimal cr = scaled(l.creditAmount());
            if ((dr.compareTo(BigDecimal.ZERO) > 0 && cr.compareTo(BigDecimal.ZERO) > 0)
                    || (dr.compareTo(BigDecimal.ZERO) == 0 && cr.compareTo(BigDecimal.ZERO) == 0)) {
                throw new IllegalArgumentException("Each journal line must specify either a positive debit OR credit amount.");
            }
            specs.add(new LineSpec(acct, dr, cr, l.partyType(), l.partyId(), l.partyName(), l.costCenter(), l.memo()));
        }
        JournalEntry saved = persistEntry(
                org, req.entryDate(), JournalSourceType.MANUAL, null, null,
                "Journal", req.narration(), postedBy, specs);
        return mapEntry(saved);
    }

    // --- Auto-posting domain hooks ---

    @Transactional
    public void postSalesInvoice(SalesInvoice inv) {
        if (inv == null || inv.getStatus() != SalesInvoiceStatus.POSTED) return;
        Long orgId = inv.getOrganization().getId();
        if (alreadyPosted(orgId, JournalSourceType.SALES_INVOICE, inv.getId())) return;
        Map<String, GlAccount> coa = loadSysCoa(orgId);

        BigDecimal total = scaled(inv.getTotalAmount());
        if (total.compareTo(BigDecimal.ZERO) <= 0) return;
        TaxSplit tax = extractTaxSplit(inv.getGstTotals(), inv.getTaxAmount());
        BigDecimal revenue = total.subtract(tax.total()).max(BigDecimal.ZERO);

        List<LineSpec> lines = new ArrayList<>();
        lines.add(dr(coa.get("AR"), total, "CUSTOMER", inv.getCustomer().getId(), inv.getCustomer().getName(),
                "Invoice " + inv.getInvoiceNumber()));
        if (revenue.compareTo(BigDecimal.ZERO) > 0) {
            lines.add(cr(coa.get("SALES"), revenue, null, null, null, "Sales revenue"));
        }
        addTaxCredits(lines, coa, tax, true);
        persistEntry(inv.getOrganization(), inv.getInvoiceDate(), JournalSourceType.SALES_INVOICE,
                inv.getId(), inv.getInvoiceNumber(), "Sales",
                "Sales Invoice " + inv.getInvoiceNumber() + " · " + inv.getCustomer().getName(),
                "system", lines);
    }

    @Transactional
    public void postPurchaseInvoice(PurchaseInvoice inv) {
        if (inv == null || inv.getStatus() != PurchaseInvoiceStatus.POSTED) return;
        Long orgId = inv.getOrganization().getId();
        if (alreadyPosted(orgId, JournalSourceType.PURCHASE_INVOICE, inv.getId())) return;
        Map<String, GlAccount> coa = loadSysCoa(orgId);

        BigDecimal total = scaled(inv.getTotalAmount());
        if (total.compareTo(BigDecimal.ZERO) <= 0) return;
        TaxSplit tax = extractTaxSplit(inv.getGstTotals(), inv.getTaxAmount());
        BigDecimal netBase = total.subtract(tax.total()).max(BigDecimal.ZERO);

        List<LineSpec> lines = new ArrayList<>();
        if (netBase.compareTo(BigDecimal.ZERO) > 0) {
            lines.add(dr(coa.get("GRNI"), netBase, null, null, null, "GRN clearing " + inv.getInvoiceNumber()));
        }
        addTaxDebits(lines, coa, tax, false);
        lines.add(cr(coa.get("AP"), total, "SUPPLIER", inv.getSupplier().getId(), inv.getSupplier().getName(),
                "Supplier bill " + inv.getSupplierInvoiceNumber()));
        persistEntry(inv.getOrganization(), inv.getInvoiceDate(), JournalSourceType.PURCHASE_INVOICE,
                inv.getId(), inv.getInvoiceNumber(), "Purchase",
                "Purchase Invoice " + inv.getInvoiceNumber() + " · " + inv.getSupplier().getName(),
                "system", lines);
    }

    @Transactional
    public void postCustomerReceipt(CustomerReceipt r) {
        if (r == null || r.getStatus() != CustomerReceiptStatus.POSTED) return;
        Long orgId = r.getOrganization().getId();
        if (alreadyPosted(orgId, JournalSourceType.CUSTOMER_RECEIPT, r.getId())) return;
        Map<String, GlAccount> coa = loadSysCoa(orgId);

        BigDecimal amt = scaled(r.getAmount());
        if (amt.compareTo(BigDecimal.ZERO) <= 0) return;
        GlAccount cashBank = r.getPaymentMethod() == PaymentMethod.CASH ? coa.get("CASH") : coa.get("BANK");

        List<LineSpec> lines = List.of(
                dr(cashBank, amt, null, null, null, "Receipt " + r.getReceiptNumber()),
                cr(coa.get("AR"), amt, "CUSTOMER", r.getCustomer().getId(), r.getCustomer().getName(),
                        "Against " + r.getSalesInvoice().getInvoiceNumber())
        );
        persistEntry(r.getOrganization(), r.getReceiptDate(), JournalSourceType.CUSTOMER_RECEIPT,
                r.getId(), r.getReceiptNumber(), "Receipt",
                "Customer Receipt " + r.getReceiptNumber() + " · " + r.getCustomer().getName(),
                "system", lines);
    }

    @Transactional
    public void postSupplierPayment(SupplierPayment p) {
        if (p == null || p.getStatus() != SupplierPaymentStatus.POSTED) return;
        Long orgId = p.getOrganization().getId();
        if (alreadyPosted(orgId, JournalSourceType.SUPPLIER_PAYMENT, p.getId())) return;
        Map<String, GlAccount> coa = loadSysCoa(orgId);

        BigDecimal amt = scaled(p.getAmount());
        if (amt.compareTo(BigDecimal.ZERO) <= 0) return;
        GlAccount cashBank = p.getPaymentMethod() == PaymentMethod.CASH ? coa.get("CASH") : coa.get("BANK");

        List<LineSpec> lines = List.of(
                dr(coa.get("AP"), amt, "SUPPLIER", p.getSupplier().getId(), p.getSupplier().getName(),
                        "Against " + p.getPurchaseInvoice().getInvoiceNumber()),
                cr(cashBank, amt, null, null, null, "Payment " + p.getPaymentNumber())
        );
        persistEntry(p.getOrganization(), p.getPaymentDate(), JournalSourceType.SUPPLIER_PAYMENT,
                p.getId(), p.getPaymentNumber(), "Payment",
                "Supplier Payment " + p.getPaymentNumber() + " · " + p.getSupplier().getName(),
                "system", lines);
    }

    @Transactional
    public void postSalesCreditNote(SalesCreditNote note) {
        if (note == null || note.getStatus() != SalesCreditNoteStatus.POSTED) return;
        Long orgId = note.getOrganization().getId();
        if (alreadyPosted(orgId, JournalSourceType.SALES_CREDIT_NOTE, note.getId())) return;
        Map<String, GlAccount> coa = loadSysCoa(orgId);

        BigDecimal total = scaled(note.getAmount());
        if (total.compareTo(BigDecimal.ZERO) <= 0) return;
        TaxSplit tax = extractTaxSplit(note.getGstTotals(), note.getTaxAmount());
        BigDecimal net = total.subtract(tax.total()).max(BigDecimal.ZERO);

        List<LineSpec> lines = new ArrayList<>();
        if (net.compareTo(BigDecimal.ZERO) > 0) {
            lines.add(dr(coa.get("SALES_RETURNS"), net, null, null, null, "Sales return " + note.getCreditNoteNumber()));
        }
        addTaxDebits(lines, coa, tax, true);
        lines.add(cr(coa.get("AR"), total, "CUSTOMER", note.getCustomer().getId(), note.getCustomer().getName(),
                "Credit Note " + note.getCreditNoteNumber()));
        persistEntry(note.getOrganization(), note.getCreditNoteDate(), JournalSourceType.SALES_CREDIT_NOTE,
                note.getId(), note.getCreditNoteNumber(), "Credit Note",
                "Sales Credit Note " + note.getCreditNoteNumber() + " · " + note.getCustomer().getName(),
                "system", lines);
    }

    @Transactional
    public void postPurchaseDebitNote(PurchaseDebitNote dn) {
        if (dn == null || dn.getStatus() != PurchaseDebitNoteStatus.POSTED) return;
        Long orgId = dn.getOrganization().getId();
        if (alreadyPosted(orgId, JournalSourceType.PURCHASE_DEBIT_NOTE, dn.getId())) return;
        Map<String, GlAccount> coa = loadSysCoa(orgId);

        BigDecimal total = scaled(dn.getTotalAmount());
        if (total.compareTo(BigDecimal.ZERO) <= 0) return;
        TaxSplit tax = extractTaxSplit(dn.getGstTotals(), dn.getTaxAmount());
        BigDecimal net = total.subtract(tax.total()).max(BigDecimal.ZERO);

        List<LineSpec> lines = new ArrayList<>();
        lines.add(dr(coa.get("AP"), total, "SUPPLIER", dn.getSupplier().getId(), dn.getSupplier().getName(),
                "Debit Note " + dn.getDebitNoteNumber()));
        if (net.compareTo(BigDecimal.ZERO) > 0) {
            lines.add(cr(coa.get("INVENTORY"), net, null, null, null, "RTV stock return"));
        }
        addTaxCredits(lines, coa, tax, false);
        persistEntry(dn.getOrganization(), dn.getDebitNoteDate(), JournalSourceType.PURCHASE_DEBIT_NOTE,
                dn.getId(), dn.getDebitNoteNumber(), "Debit Note",
                "Purchase Debit Note " + dn.getDebitNoteNumber() + " · " + dn.getSupplier().getName(),
                "system", lines);
    }

    @Transactional
    public void postExpense(Expense exp) {
        if (exp == null || exp.getStatus() != ExpenseStatus.POSTED) return;
        Long orgId = exp.getOrganization().getId();
        if (alreadyPosted(orgId, JournalSourceType.EXPENSE, exp.getId())) return;
        Map<String, GlAccount> coa = loadSysCoa(orgId);

        BigDecimal amt = scaled(exp.getAmount());
        if (amt.compareTo(BigDecimal.ZERO) <= 0) return;
        GlAccount cashBank = exp.getPaymentMethod() == PaymentMethod.CASH ? coa.get("CASH") : coa.get("BANK");

        List<LineSpec> lines = List.of(
                dr(coa.get("OPEX_GENERAL"), amt, null, null, exp.getPaidTo(), exp.getDescription()),
                cr(cashBank, amt, null, null, null, "Expense " + exp.getExpenseNumber())
        );
        persistEntry(exp.getOrganization(), exp.getExpenseDate(), JournalSourceType.EXPENSE,
                exp.getId(), exp.getExpenseNumber(), "Payment",
                "Expense " + exp.getExpenseNumber() + " · " + exp.getCategory().getName(),
                "system", lines);
    }

    @Transactional
    public void postInventoryMovement(StockMovement mv) {
        if (mv == null || mv.getId() == null || mv.getTotalValue() == null) return;
        BigDecimal value = scaled(mv.getTotalValue());
        if (value.compareTo(BigDecimal.ZERO) <= 0) return;

        String mt = mv.getMovementType();
        if ("TRANSFER_IN".equals(mt) || "TRANSFER_OUT".equals(mt) || "OUTBOUND_RTV".equals(mt)) {
            return;
        }

        JournalSourceType srcType;
        String drSys;
        String crSys;
        switch (mt) {
            case "INBOUND_RECEIPT" -> {
                srcType = JournalSourceType.GRN_RECEIPT;
                drSys = "INVENTORY";
                crSys = "GRNI";
            }
            case "OPENING_STOCK" -> {
                srcType = JournalSourceType.GRN_RECEIPT;
                drSys = "INVENTORY";
                crSys = "RETAINED_EARNINGS";
            }
            case "MATERIAL_ISSUE", "SUBCONTRACT_ISSUE" -> {
                srcType = JournalSourceType.WIP_ISSUE;
                drSys = "WIP";
                crSys = "INVENTORY";
            }
            case "MATERIAL_RETURN", "SUBCONTRACT_RECEIPT", "PRODUCTION_RECEIPT" -> {
                srcType = JournalSourceType.WIP_COMPLETION;
                drSys = "INVENTORY";
                crSys = "WIP";
            }
            case "MAINTENANCE_ISSUE" -> {
                srcType = JournalSourceType.MAINTENANCE_SPARE_ISSUE;
                drSys = "OPEX_GENERAL";
                crSys = "INVENTORY";
            }
            case "SALES_DISPATCH", "ADJUSTMENT_OUT" -> {
                srcType = JournalSourceType.COGS_OUTBOUND;
                drSys = "COGS";
                crSys = "INVENTORY";
            }
            case "SALES_RETURN", "ADJUSTMENT_IN" -> {
                srcType = JournalSourceType.COGS_OUTBOUND;
                drSys = "INVENTORY";
                crSys = "COGS";
            }
            default -> {
                return;
            }
        }

        Long orgId = mv.getOrganization().getId();
        if (alreadyPosted(orgId, srcType, mv.getId())) return;
        Map<String, GlAccount> coa = loadSysCoa(orgId);
        String itemName = mv.getItem() != null ? mv.getItem().getName() : "Item";
        String memo = mt + " · " + itemName + " (" + mv.getQuantity() + ")";

        List<LineSpec> lines = List.of(
                dr(coa.get(drSys), value, null, null, null, memo),
                cr(coa.get(crSys), value, null, null, null, memo)
        );
        LocalDate date = mv.getMovementDate() != null ? mv.getMovementDate() : LocalDate.now();
        persistEntry(mv.getOrganization(), date, srcType, mv.getId(), mv.getReferenceNumber(),
                "Journal", memo, "system", lines);
    }

    // --- Internal helpers ---

    private record LineSpec(
            GlAccount account, BigDecimal debit, BigDecimal credit,
            String partyType, Long partyId, String partyName, String costCenter, String memo) {}

    private record TaxSplit(BigDecimal cgst, BigDecimal sgst, BigDecimal igst, BigDecimal total) {}

    private static TaxSplit extractTaxSplit(GstHeaderTotals gst, BigDecimal fallbackTotal) {
        if (gst != null) {
            BigDecimal c = scaled(gst.getCgstAmount());
            BigDecimal s = scaled(gst.getSgstAmount());
            BigDecimal i = scaled(gst.getIgstAmount());
            BigDecimal sum = c.add(s).add(i);
            if (sum.compareTo(BigDecimal.ZERO) > 0) {
                return new TaxSplit(c, s, i, sum);
            }
        }
        BigDecimal fb = scaled(fallbackTotal);
        return new TaxSplit(BigDecimal.ZERO, BigDecimal.ZERO, fb, fb);
    }

    private void addTaxCredits(List<LineSpec> lines, Map<String, GlAccount> coa, TaxSplit t, boolean output) {
        String p = output ? "_OUTPUT" : "_INPUT";
        if (t.cgst().compareTo(BigDecimal.ZERO) > 0) lines.add(cr(coa.get("CGST" + p), t.cgst(), null, null, null, "CGST"));
        if (t.sgst().compareTo(BigDecimal.ZERO) > 0) lines.add(cr(coa.get("SGST" + p), t.sgst(), null, null, null, "SGST"));
        if (t.igst().compareTo(BigDecimal.ZERO) > 0) lines.add(cr(coa.get("IGST" + p), t.igst(), null, null, null, "IGST"));
    }

    private void addTaxDebits(List<LineSpec> lines, Map<String, GlAccount> coa, TaxSplit t, boolean output) {
        String p = output ? "_OUTPUT" : "_INPUT";
        if (t.cgst().compareTo(BigDecimal.ZERO) > 0) lines.add(dr(coa.get("CGST" + p), t.cgst(), null, null, null, "CGST"));
        if (t.sgst().compareTo(BigDecimal.ZERO) > 0) lines.add(dr(coa.get("SGST" + p), t.sgst(), null, null, null, "SGST"));
        if (t.igst().compareTo(BigDecimal.ZERO) > 0) lines.add(dr(coa.get("IGST" + p), t.igst(), null, null, null, "IGST"));
    }

    private static LineSpec dr(GlAccount a, BigDecimal amt, String pt, Long pid, String pn, String memo) {
        return new LineSpec(a, amt, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), pt, pid, pn, null, memo);
    }

    private static LineSpec cr(GlAccount a, BigDecimal amt, String pt, Long pid, String pn, String memo) {
        return new LineSpec(a, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), amt, pt, pid, pn, null, memo);
    }

    private boolean alreadyPosted(Long orgId, JournalSourceType srcType, Long srcId) {
        return srcId != null && journalRepository.existsByOrganizationIdAndSourceTypeAndSourceId(orgId, srcType, srcId);
    }

    private Map<String, GlAccount> loadSysCoa(Long orgId) {
        ensureDefaultCoa(orgId);
        return accountRepository.findByOrganizationIdOrderByAccountCodeAsc(orgId).stream()
                .filter(a -> a.getSystemCode() != null)
                .collect(Collectors.toMap(GlAccount::getSystemCode, Function.identity(), (a, b) -> a));
    }

    private JournalEntry persistEntry(
            Organization org, LocalDate date, JournalSourceType sourceType, Long sourceId,
            String sourceRef, String voucherType, String narration, String postedBy, List<LineSpec> specs) {
        BigDecimal sumDr = specs.stream().map(LineSpec::debit).reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        BigDecimal sumCr = specs.stream().map(LineSpec::credit).reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);

        if (sumDr.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Journal entry total must be greater than zero.");
        }
        if (sumDr.compareTo(sumCr) != 0) {
            throw new IllegalArgumentException(
                    "Unbalanced journal entry: total debits (" + sumDr + ") must equal total credits (" + sumCr + ").");
        }

        int nextNum = journalRepository.findMaxEntryNumberByOrganizationId(org.getId()) + 1;
        JournalEntry entry = JournalEntry.builder()
                .organization(org)
                .entryNumber(String.format("%s%03d", JV_PREFIX, nextNum))
                .entryDate(date != null ? date : LocalDate.now())
                .sourceType(sourceType)
                .sourceId(sourceId)
                .sourceRefNumber(sourceRef)
                .voucherType(voucherType)
                .narration(narration)
                .totalDebit(sumDr)
                .totalCredit(sumCr)
                .status(JournalEntryStatus.POSTED)
                .postedBy(postedBy)
                .build();

        for (LineSpec spec : specs) {
            entry.addLine(JournalLine.builder()
                    .glAccount(spec.account())
                    .debitAmount(spec.debit())
                    .creditAmount(spec.credit())
                    .partyType(spec.partyType())
                    .partyId(spec.partyId())
                    .partyName(spec.partyName())
                    .costCenter(spec.costCenter())
                    .memo(spec.memo())
                    .build());
        }
        return journalRepository.save(entry);
    }

    private GlAccountResponse mapAccount(GlAccount a) {
        return new GlAccountResponse(
                a.getId(), a.getAccountCode(), a.getName(), a.getAccountType(),
                a.getSubType(), a.getParent() != null ? a.getParent().getId() : null,
                a.getSystemCode(), a.getTallyLedgerName(), a.isActive());
    }

    private JournalEntryResponse mapEntry(JournalEntry e) {
        List<JournalEntryResponse.Line> lines = e.getLines().stream()
                .map(l -> new JournalEntryResponse.Line(
                        l.getId(), l.getGlAccount().getId(),
                        l.getGlAccount().getAccountCode(), l.getGlAccount().getName(),
                        l.getDebitAmount(), l.getCreditAmount(),
                        l.getPartyType(), l.getPartyId(), l.getPartyName(),
                        l.getCostCenter(), l.getMemo()))
                .toList();
        return new JournalEntryResponse(
                e.getId(), e.getEntryNumber(), e.getEntryDate(), e.getSourceType(),
                e.getSourceId(), e.getSourceRefNumber(), e.getVoucherType(), e.getNarration(),
                e.getTotalDebit(), e.getTotalCredit(), e.getStatus(), e.getPostedBy(),
                lines, e.getCreatedAt());
    }

    private static BigDecimal scaled(BigDecimal v) {
        return v == null ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP) : v.setScale(2, RoundingMode.HALF_UP);
    }

    private static void requireOrg(Long orgId) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
    }
}
