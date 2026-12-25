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
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class TaxCalculationAndGstTests {

    @Autowired private TaxCalculationService taxCalculationService;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository organizationConfigRepository;
    @Autowired private ItemTypeRepository itemTypeRepository;
    @Autowired private ItemRepository itemRepository;
    @Autowired private CustomerRepository customerRepository;
    @Autowired private SupplierRepository supplierRepository;
    @Autowired private WarehouseRepository warehouseRepository;
    @Autowired private OpeningStockService openingStockService;
    @Autowired private SalesOrderService salesOrderService;
    @Autowired private DispatchOrderService dispatchOrderService;
    @Autowired private SalesInvoiceService salesInvoiceService;
    @Autowired private SalesCreditNoteService salesCreditNoteService;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private GoodsReceiptService goodsReceiptService;
    @Autowired private PurchaseInvoiceService purchaseInvoiceService;

    @Test
    void unitTaxCalculationHandlesDiscountsIntrastateInterstateAndHsnSummary() {
        // 10 qty * 100.00 = 1000.00; 10% disc = 100.00; taxable = 900.00; 18% GST = 162.00
        TaxCalculationService.LineCalculation intra = taxCalculationService.computeLine(
                "7308", new BigDecimal("10"), new BigDecimal("100.00"),
                new BigDecimal("10"), null, new BigDecimal("18"),
                TaxCalculationService.MODE_INTRASTATE);
        assertEquals(new BigDecimal("100.00"), intra.discountAmount());
        assertEquals(new BigDecimal("900.00"), intra.taxableAmount());
        assertEquals(new BigDecimal("81.00"), intra.cgstAmount());
        assertEquals(new BigDecimal("81.00"), intra.sgstAmount());
        assertEquals(new BigDecimal("0.00"), intra.igstAmount());
        assertEquals(new BigDecimal("162.00"), intra.taxAmount());
        assertEquals(new BigDecimal("1062.00"), intra.lineTotal());

        TaxCalculationService.LineCalculation inter = taxCalculationService.computeLine(
                "8481", new BigDecimal("2"), new BigDecimal("500.00"),
                null, new BigDecimal("50.00"), new BigDecimal("5"),
                TaxCalculationService.MODE_INTERSTATE);
        assertEquals(new BigDecimal("50.00"), inter.discountAmount());
        assertEquals(new BigDecimal("950.00"), inter.taxableAmount());
        assertEquals(new BigDecimal("0.00"), inter.cgstAmount());
        assertEquals(new BigDecimal("0.00"), inter.sgstAmount());
        assertEquals(new BigDecimal("47.50"), inter.igstAmount());
        assertEquals(new BigDecimal("997.50"), inter.lineTotal());

        assertEquals(TaxCalculationService.MODE_INTRASTATE,
                TaxCalculationService.resolveGstMode("27AAACP1234A1Z5", "27BBBBB1234B1Z6"));
        assertEquals(TaxCalculationService.MODE_INTERSTATE,
                TaxCalculationService.resolveGstMode("27AAACP1234A1Z5", "29BBBBB1234B1Z6"));
    }

    @Test
    void mixedSlabSalesInvoiceIgnoresClientTaxTamperingAndPropagatesToCreditNote() {
        String uid = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("GST Mfg " + uid).slug("gst-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());

        organizationConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .workspaceSettings(OrganizationConfig.WorkspaceSettings.builder()
                        .taxEnabled(true)
                        .gstin("27AAACP1234A1Z5")
                        .defaultGstPercent(18.0)
                        .build())
                .build());

        ItemType type = itemTypeRepository.save(ItemType.builder()
                .organization(org).name("Finished Goods").build());

        Item item5 = itemRepository.save(Item.builder()
                .organization(org).itemCode("SKU-5-" + uid).name("Bolt Pack")
                .itemType(type).unitOfMeasure("PCS").hsnCode("7318")
                .defaultGstPercent(new BigDecimal("5.00")).active(true).build());
        Item item18 = itemRepository.save(Item.builder()
                .organization(org).itemCode("SKU-18-" + uid).name("Control Valve")
                .itemType(type).unitOfMeasure("PCS").hsnCode("8481")
                .defaultGstPercent(new BigDecimal("18.00")).active(true).build());

        Warehouse wh = warehouseRepository.save(Warehouse.builder()
                .organization(org).warehouseCode("WH-FG").name("FG Store").active(true).build());

        openingStockService.createOpeningStock(org.getId(), CreateOpeningStockRequest.builder()
                .openingDate(LocalDate.now())
                .warehouseId(wh.getId())
                .notes("Init")
                .postImmediately(true)
                .items(List.of(
                        new OpeningStockItemRequest(item5.getId(), new BigDecimal("100")),
                        new OpeningStockItemRequest(item18.getId(), new BigDecimal("100"))
                ))
                .build());

        // Intrastate customer (27...)
        Customer intraCustomer = customerRepository.save(Customer.builder()
                .organization(org).customerCode("CUST-MH-" + uid).name("Pune Buyers")
                .taxId("27CCCCC1234C1Z1").active(true).build());

        // Line 1: 10 * 100 = 1000, 10% disc -> taxable 900 @ 5% GST = 45.00 (22.50 CGST + 22.50 SGST)
        // Line 2: 2 * 500 = 1000, 0% disc -> taxable 1000 @ 18% GST = 180.00 (90.00 CGST + 90.00 SGST)
        // Total subtotal = 1900.00, tax = 225.00 (112.50 CGST + 112.50 SGST), total = 2125.00
        SalesOrderResponse so = salesOrderService.createSalesOrder(org.getId(), new CreateSalesOrderRequest(
                null, intraCustomer.getId(), wh.getId(), LocalDate.now(), null,
                null, null, null, null, SalesOrderStatus.CONFIRMED,
                List.of(
                        new SalesOrderItemRequest(null, item5.getId(), new BigDecimal("10"), new BigDecimal("100.00"),
                                new BigDecimal("10"), null, null, null),
                        new SalesOrderItemRequest(null, item18.getId(), new BigDecimal("2"), new BigDecimal("500.00"),
                                null, null, null, null)
                ),
                null));

        assertEquals(new BigDecimal("1900.00"), so.subtotal());
        assertEquals(new BigDecimal("225.00"), so.taxAmount());
        assertEquals(new BigDecimal("112.50"), so.cgstAmount());
        assertEquals(new BigDecimal("112.50"), so.sgstAmount());
        assertEquals(new BigDecimal("0.00"), so.igstAmount());
        assertEquals(new BigDecimal("2125.00"), so.totalAmount());
        assertEquals(2, so.hsnSummary().size());

        DispatchOrderResponse dispatch = dispatchOrderService.createDispatchOrder(org.getId(), new CreateDispatchOrderRequest(
                null, so.id(), LocalDate.now(), null, null, null, null, null, null, DispatchOrderStatus.POSTED,
                so.items().stream().map(it -> new DispatchOrderItemRequest(it.id(), it.itemId(), it.orderedQuantity())).toList()
        ));

        // Attacker / tampered client sends taxAmount = 0.00 -> MUST BE IGNORED
        SalesInvoiceResponse invoice = salesInvoiceService.createSalesInvoice(org.getId(), new CreateSalesInvoiceRequest(
                null, LocalDate.now(), LocalDate.now().plusDays(30),
                dispatch.id(), BigDecimal.ZERO, "Tamper test", SalesInvoiceStatus.POSTED));

        assertEquals(new BigDecimal("1900.00"), invoice.subtotal());
        assertEquals(new BigDecimal("100.00"), invoice.discountAmount());
        assertEquals(new BigDecimal("225.00"), invoice.taxAmount());
        assertEquals(new BigDecimal("112.50"), invoice.cgstAmount());
        assertEquals(new BigDecimal("112.50"), invoice.sgstAmount());
        assertEquals(new BigDecimal("0.00"), invoice.igstAmount());
        assertEquals(TaxCalculationService.MODE_INTRASTATE, invoice.gstMode());
        assertEquals(new BigDecimal("2125.00"), invoice.totalAmount());
        assertEquals(2, invoice.hsnSummary().size());

        byte[] pdf = salesInvoiceService.generateInvoicePdf(org.getId(), invoice.id());
        assertTrue(pdf.length > 500);
        assertTrue(new String(pdf, 0, 5, StandardCharsets.US_ASCII).startsWith("%PDF"));

        // Credit note returning 5 units of item5 (half of 900 taxable = 450.00, 5% GST = 22.50 -> 472.50)
        SalesCreditNoteResponse cn = salesCreditNoteService.createCreditNote(org.getId(), new CreateSalesCreditNoteRequest(
                null, LocalDate.now(), invoice.id(),
                List.of(new SalesCreditNoteItemRequest(invoice.items().get(0).id(), new BigDecimal("5"))),
                false, null, "Returned", null, SalesCreditNoteStatus.POSTED
        ));
        assertEquals(new BigDecimal("450.00"), cn.subtotal());
        assertEquals(new BigDecimal("22.50"), cn.taxAmount());
        assertEquals(new BigDecimal("11.25"), cn.cgstAmount());
        assertEquals(new BigDecimal("11.25"), cn.sgstAmount());
        assertEquals(new BigDecimal("472.50"), cn.amount());
    }

    @Test
    void interstatePurchaseOrderAndPurchaseInvoiceCalculateIgstIgnoringTamperedTax() {
        String uid = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("Interstate Corp " + uid).slug("inter-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());

        organizationConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .workspaceSettings(OrganizationConfig.WorkspaceSettings.builder()
                        .taxEnabled(true)
                        .gstin("27AAACP1234A1Z5")
                        .defaultGstPercent(18.0)
                        .build())
                .build());

        ItemType type = itemTypeRepository.save(ItemType.builder()
                .organization(org).name("Raw Materials").build());
        Item raw = itemRepository.save(Item.builder()
                .organization(org).itemCode("RAW-" + uid).name("Steel Coil")
                .itemType(type).unitOfMeasure("KG").hsnCode("7208")
                .defaultGstPercent(new BigDecimal("18.00")).active(true).build());
        Warehouse wh = warehouseRepository.save(Warehouse.builder()
                .organization(org).warehouseCode("WH-RM").name("RM Store").active(true).build());

        // Interstate supplier (29 = Karnataka vs 27 = Maharashtra org)
        Supplier supplier = supplierRepository.save(Supplier.builder()
                .organization(org).supplierCode("SUP-KA-" + uid).name("Bengaluru Steels")
                .taxId("29DDDDD1234D1Z9").active(true).build());

        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(), new CreatePurchaseOrderRequest(
                null, supplier.getId(), wh.getId(), LocalDate.now(), null, null, PurchaseOrderStatus.ISSUED,
                List.of(new PurchaseOrderItemRequest(raw.getId(), new BigDecimal("10"), new BigDecimal("200.00"),
                        new BigDecimal("5"), null, null, null)),
                null));
        // 10 * 200 = 2000; 5% disc = 100; taxable = 1900; 18% IGST = 342; total = 2242
        assertEquals(new BigDecimal("1900.00"), po.subtotal());
        assertEquals(new BigDecimal("342.00"), po.taxAmount());
        assertEquals(new BigDecimal("0.00"), po.cgstAmount());
        assertEquals(new BigDecimal("342.00"), po.igstAmount());
        assertEquals(TaxCalculationService.MODE_INTERSTATE, po.gstMode());
        assertEquals(new BigDecimal("2242.00"), po.totalAmount());

        GoodsReceiptResponse grn = goodsReceiptService.createGoodsReceipt(org.getId(), new CreateGoodsReceiptRequest(
                null, po.id(), LocalDate.now(), null, null, GoodsReceiptStatus.POSTED,
                List.of(new GoodsReceiptItemRequest(po.items().get(0).id(), raw.getId(), new BigDecimal("10")))
        ));

        PurchaseInvoiceResponse pi = purchaseInvoiceService.createPurchaseInvoice(org.getId(), new CreatePurchaseInvoiceRequest(
                null, "SUP-BILL-" + uid, LocalDate.now(), LocalDate.now().plusDays(15), grn.id(),
                BigDecimal.ZERO, null, null, null, null, PurchaseInvoiceStatus.POSTED,
                List.of(new PurchaseInvoiceItemRequest(grn.items().get(0).id(), raw.getId(), new BigDecimal("200.00")))
        ));
        assertEquals(new BigDecimal("1900.00"), pi.subtotal());
        assertEquals(new BigDecimal("342.00"), pi.taxAmount());
        assertEquals(new BigDecimal("342.00"), pi.igstAmount());
        assertEquals(new BigDecimal("0.00"), pi.cgstAmount());
        assertEquals(new BigDecimal("2242.00"), pi.totalAmount());
    }
}
