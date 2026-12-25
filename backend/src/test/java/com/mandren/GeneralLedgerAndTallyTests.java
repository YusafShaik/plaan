package com.mandren;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.repository.*;
import com.mandren.service.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class GeneralLedgerAndTallyTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository orgConfigRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private SupplierService supplierService;
    @Autowired private CustomerRepository customerRepository;
    @Autowired private ItemTypeRepository itemTypeRepository;
    @Autowired private ItemRepository itemRepository;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private GoodsReceiptService goodsReceiptService;
    @Autowired private PurchaseInvoiceService purchaseInvoiceService;
    @Autowired private SupplierPaymentService supplierPaymentService;
    @Autowired private SalesOrderService salesOrderService;
    @Autowired private DispatchOrderService dispatchOrderService;
    @Autowired private SalesInvoiceService salesInvoiceService;
    @Autowired private CustomerReceiptService customerReceiptService;
    @Autowired private AccountingPostingService accountingService;
    @Autowired private FinancialReportService reportService;
    @Autowired private TallyExportService tallyExportService;

    @Test
    void fullProcurementSalesCogsLoopPostsBalancedJournalsAndReconcilesStatements() {
        String uid = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("GL Mfg " + uid).slug("gl-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());
        orgConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(Set.of("MANUFACTURING", "INVENTORY", "MASTER_DATA", "PROCUREMENT", "SALES", "DISPATCH", "FINANCE"))
                .workspaceSettings(OrganizationConfig.WorkspaceSettings.builder()
                        .taxEnabled(true)
                        .gstin("27AAACP1234A1Z5")
                        .defaultGstPercent(18.0)
                        .build())
                .flowPolicies(OrganizationConfig.FlowPolicies.builder().incomingQcRequired(false).build())
                .build());

        WarehouseResponse wh = warehouseService.createWarehouse(org.getId(),
                new CreateWarehouseRequest("WH-GL", "Main Store", "BLR", "Plant", true));
        SupplierResponse supplier = supplierService.createSupplier(org.getId(),
                new CreateSupplierRequest("SUP-GL", "Bharat Steel", null, null, null, "27SSSUP1234S1Z2", null, true));
        Customer customer = customerRepository.save(Customer.builder()
                .organization(org).customerCode("CUS-GL-" + uid).name("Tata Buyers")
                .taxId("27CCCUS1234C1Z9").active(true).build());

        ItemType type = itemTypeRepository.save(ItemType.builder().organization(org).name("Goods").build());
        Item item = itemRepository.save(Item.builder()
                .organization(org).itemCode("ITM-GL-" + uid).name("Precision Bearing")
                .itemType(type).unitOfMeasure("PCS").hsnCode("8482")
                .defaultGstPercent(new BigDecimal("18.00")).active(true).build());

        // 1. PO + GRN: 10 units @ 60.00 = 600.00 -> Dr Inventory 600 / Cr GRNI 600
        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(),
                new CreatePurchaseOrderRequest(null, supplier.id(), wh.id(), LocalDate.now(), null, null,
                        PurchaseOrderStatus.ISSUED,
                        List.of(new PurchaseOrderItemRequest(item.getId(), new BigDecimal("10"), new BigDecimal("60.00")))));
        GoodsReceiptResponse draftGrn = goodsReceiptService.createGoodsReceipt(org.getId(),
                new CreateGoodsReceiptRequest(null, po.id(), LocalDate.now(), "DC-1", null, GoodsReceiptStatus.DRAFT,
                        List.of(new GoodsReceiptItemRequest(po.items().get(0).id(), item.getId(), new BigDecimal("10")))));
        GoodsReceiptResponse grn = goodsReceiptService.postGoodsReceipt(org.getId(), draftGrn.id());

        // 2. Purchase Invoice + Payment: 600 + 18% GST = 708.00 -> Dr GRNI 600, Input GST 108 / Cr AP 708 -> Dr AP 708 / Cr Bank 708
        PurchaseInvoiceResponse pi = purchaseInvoiceService.createPurchaseInvoice(org.getId(),
                new CreatePurchaseInvoiceRequest(null, "SUP-INV-GL1", LocalDate.now(), LocalDate.now().plusDays(15),
                        grn.id(), null, null, null, null, null, PurchaseInvoiceStatus.POSTED,
                        List.of(new PurchaseInvoiceItemRequest(grn.items().get(0).id(), item.getId(), new BigDecimal("60.00")))));
        assertEquals(new BigDecimal("708.00"), pi.totalAmount());

        supplierPaymentService.createPayment(org.getId(), new CreateSupplierPaymentRequest(
                null, LocalDate.now(), pi.id(), new BigDecimal("708.00"), PaymentMethod.BANK_TRANSFER,
                "NEFT-1", null, SupplierPaymentStatus.POSTED));

        // 3. Sales Order + Dispatch + Invoice + Receipt:
        // Dispatch 10 units -> COGS = 600.00 (Dr COGS 600 / Cr Inventory 600)
        // Sales Invoice: 10 * 100 + 18% GST = 1180.00 (Dr AR 1180 / Cr Sales 1000, Output CGST 90, Output SGST 90)
        // Customer Receipt: 1180.00 via Bank (Dr Bank 1180 / Cr AR 1180)
        SalesOrderResponse so = salesOrderService.createSalesOrder(org.getId(), new CreateSalesOrderRequest(
                null, customer.getId(), wh.id(), LocalDate.now(), null, null, null, null, null,
                SalesOrderStatus.CONFIRMED,
                List.of(new SalesOrderItemRequest(null, item.getId(), new BigDecimal("10"), new BigDecimal("100.00"),
                        null, null, null, null)),
                null));
        DispatchOrderResponse dispatch = dispatchOrderService.createDispatchOrder(org.getId(),
                new CreateDispatchOrderRequest(null, so.id(), LocalDate.now(), null, null, null, null, null, null,
                        DispatchOrderStatus.POSTED,
                        List.of(new DispatchOrderItemRequest(so.items().get(0).id(), item.getId(), new BigDecimal("10")))));
        SalesInvoiceResponse si = salesInvoiceService.createSalesInvoice(org.getId(),
                new CreateSalesInvoiceRequest(null, LocalDate.now(), LocalDate.now().plusDays(15),
                        dispatch.id(), null, null, SalesInvoiceStatus.POSTED));
        assertEquals(new BigDecimal("1180.00"), si.totalAmount());

        customerReceiptService.createReceipt(org.getId(), new CreateCustomerReceiptRequest(
                null, LocalDate.now(), si.id(), new BigDecimal("1180.00"), PaymentMethod.BANK_TRANSFER,
                "UTR-1", null, CustomerReceiptStatus.POSTED));

        List<JournalEntryResponse> journals = accountingService.getJournalEntries(org.getId(), null, null);
        assertEquals(6, journals.size()); // GRN, PI, Payment, Dispatch COGS, SI, Receipt
        for (JournalEntryResponse jv : journals) {
            assertEquals(0, jv.totalDebit().compareTo(jv.totalCredit()), "Unbalanced JV: " + jv.entryNumber());
        }

        // Trial Balance nets to exactly 0.00
        TrialBalanceResponse tb = reportService.getTrialBalance(org.getId(), LocalDate.now().minusDays(1), LocalDate.now());
        assertEquals(0, BigDecimal.ZERO.compareTo(tb.netDifference()));
        assertEquals(0, tb.totalDebit().compareTo(tb.totalCredit()));

        // P&L: Revenue = 1000.00, COGS = 600.00 -> Gross & Net Profit = 400.00
        ProfitAndLossResponse pnl = reportService.getProfitAndLoss(org.getId(), LocalDate.now().minusDays(1), LocalDate.now());
        assertEquals(0, new BigDecimal("1000.00").compareTo(pnl.totalRevenue()));
        assertEquals(0, new BigDecimal("600.00").compareTo(pnl.totalCogs()));
        assertEquals(0, new BigDecimal("400.00").compareTo(pnl.grossProfit()));
        assertEquals(0, new BigDecimal("400.00").compareTo(pnl.netProfit()));

        // Balance Sheet: Assets (Bank 472 + Input GST 108 = 580) == Liabilities (Output GST 180) + Profit Equity (400) = 580
        BalanceSheetResponse bs = reportService.getBalanceSheet(org.getId(), LocalDate.now());
        assertEquals(0, new BigDecimal("580.00").compareTo(bs.totalAssets()));
        assertEquals(0, bs.totalAssets().compareTo(bs.totalLiabilitiesAndEquity()));

        // Bank ledger drill-down
        Long bankId = accountingService.getChartOfAccounts(org.getId()).stream()
                .filter(a -> "BANK".equals(a.systemCode())).findFirst().orElseThrow().id();
        AccountLedgerResponse bankLedger = reportService.getAccountLedger(
                org.getId(), bankId, LocalDate.now().minusDays(1), LocalDate.now());
        assertEquals(0, new BigDecimal("472.00").compareTo(bankLedger.closingBalance()));

        // Tally Prime XML export contains vouchers & GST ledgers with proper Debit/Credit sign
        String xml = tallyExportService.exportVouchersXml(org.getId(), LocalDate.now().minusDays(1), LocalDate.now());
        assertTrue(xml.contains("<ENVELOPE>"));
        assertTrue(xml.contains("<VOUCHER VCHTYPE=\"Sales\" ACTION=\"Create\">"));
        assertTrue(xml.contains("<LEDGERNAME>Output CGST</LEDGERNAME>"));
        assertTrue(xml.contains("<ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>"));
    }

    @Test
    void unbalancedManualJournalEntryIsRejected() {
        String uid = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("GL Unb " + uid).slug("gl-unb-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());
        List<GlAccountResponse> coa = accountingService.getChartOfAccounts(org.getId());
        Long cashId = coa.stream().filter(a -> "CASH".equals(a.systemCode())).findFirst().orElseThrow().id();
        Long expId = coa.stream().filter(a -> "OPEX_GENERAL".equals(a.systemCode())).findFirst().orElseThrow().id();

        assertThrows(IllegalArgumentException.class, () -> accountingService.createManualJournal(org.getId(),
                new CreateManualJournalRequest(LocalDate.now(), "Bad entry", List.of(
                        new CreateManualJournalRequest.Line(expId, new BigDecimal("500.00"), BigDecimal.ZERO, null, null, null, null, "Dr"),
                        new CreateManualJournalRequest.Line(cashId, BigDecimal.ZERO, new BigDecimal("400.00"), null, null, null, null, "Cr")
                )), "accountant@plaan.local"));

        JournalEntryResponse valid = accountingService.createManualJournal(org.getId(),
                new CreateManualJournalRequest(LocalDate.now(), "Petty cash expense", List.of(
                        new CreateManualJournalRequest.Line(expId, new BigDecimal("250.00"), BigDecimal.ZERO, null, null, null, null, "Stationery"),
                        new CreateManualJournalRequest.Line(cashId, BigDecimal.ZERO, new BigDecimal("250.00"), null, null, null, null, "Paid cash")
                )), "accountant@plaan.local");
        assertEquals(0, new BigDecimal("250.00").compareTo(valid.totalDebit()));
    }
}
