package com.mandren;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.jdbc.core.JdbcTemplate;
import com.mandren.service.gst.SandboxGstGspClient;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.response.DispatchOrderResponse;
import com.mandren.dto.response.SalesInvoiceResponse;
import com.mandren.entity.*;
import com.mandren.repository.*;
import com.mandren.service.GstComplianceService;
import com.mandren.service.SalesInvoiceService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class GstComplianceTests {

    @Autowired private OrganizationRepository organizations;
    @Autowired private CustomerRepository customers;
    @Autowired private WarehouseRepository warehouses;
    @Autowired private SalesOrderRepository salesOrders;
    @Autowired private DispatchOrderRepository dispatches;
    @Autowired private SalesInvoiceRepository invoices;
    @Autowired private GstComplianceService gstComplianceService;
    @Autowired private SalesInvoiceService salesInvoiceService;
    @Autowired private GstGspConfigRepository gspConfigs;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private EntityManager entityManager;

    private static final String SELLER_GSTIN = "29AABCP1234Q1Z9";

    private Organization org;
    private Customer customer;
    private SalesInvoice postedInvoice;
    private DispatchOrder postedDispatch;

    @BeforeEach
    void setUp() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        org = organizations.save(Organization.builder()
                .name("GST Mfg " + s)
                .slug("gst-" + s)
                .baseCurrency("INR")
                .country("India")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());
        customer = customers.save(Customer.builder()
                .organization(org)
                .customerCode("CUST-" + s)
                .name("Apex Engineering Pvt Ltd")
                .taxId("27AAECA1234F1Z5")
                .build());
        Warehouse wh = warehouses.save(Warehouse.builder()
                .organization(org)
                .warehouseCode("WH-" + s)
                .name("Main WH")
                .build());
        SalesOrder so = salesOrders.save(SalesOrder.builder()
                .organization(org)
                .orderNumber("SO-" + s)
                .customer(customer)
                .dispatchWarehouse(wh)
                .orderDate(LocalDate.now())
                .currency("INR")
                .totalAmount(new BigDecimal("11800.00"))
                .status(SalesOrderStatus.CONFIRMED)
                .build());
        postedDispatch = dispatches.save(DispatchOrder.builder()
                .organization(org)
                .dispatchNumber("DISP-" + s)
                .salesOrder(so)
                .customer(customer)
                .dispatchWarehouse(wh)
                .dispatchDate(LocalDate.now())
                .vehicleNumber("MH12AB1234")
                .status(DispatchOrderStatus.POSTED)
                .build());

        SalesInvoice inv = SalesInvoice.builder()
                .organization(org)
                .invoiceNumber("INV-" + s)
                .invoiceDate(LocalDate.now())
                .customer(customer)
                .salesOrder(so)
                .dispatchOrder(postedDispatch)
                .subtotal(new BigDecimal("10000.00"))
                .taxAmount(new BigDecimal("1800.00"))
                .gstTotals(GstHeaderTotals.builder()
                        .discountAmount(BigDecimal.ZERO)
                        .cgstAmount(new BigDecimal("900.00"))
                        .sgstAmount(new BigDecimal("900.00"))
                        .igstAmount(BigDecimal.ZERO)
                        .gstMode("INTRASTATE")
                        .build())
                .totalAmount(new BigDecimal("11800.00"))
                .outstandingAmount(new BigDecimal("11800.00"))
                .status(SalesInvoiceStatus.POSTED)
                .build();
        SalesInvoiceItem line = SalesInvoiceItem.builder()
                .description("CNC Machined Shaft")
                .unitOfMeasure("NOS")
                .quantity(new BigDecimal("10"))
                .unitPrice(new BigDecimal("1000.00"))
                .lineAmount(new BigDecimal("10000.00"))
                .build();
        line.setHsnCode("8483");
        line.setTaxableAmount(new BigDecimal("10000.00"));
        line.setGstPercent(new BigDecimal("18.00"));
        line.setCgstAmount(new BigDecimal("900.00"));
        line.setSgstAmount(new BigDecimal("900.00"));
        line.setIgstAmount(BigDecimal.ZERO);
        line.setLineTotal(new BigDecimal("11800.00"));
        inv.addItem(line);
        postedInvoice = invoices.save(inv);
    }

    private void saveSandboxGstin() {
        gstComplianceService.saveGspConfig(org.getId(),
                new GstComplianceService.SaveGspConfigRequest("SANDBOX", "SANDBOX", null, null, null, SELLER_GSTIN));
    }

    @Test
    @SuppressWarnings("unchecked")
    void gstr1SplitsUnregisteredBuyersIntoB2csAndUsesBuyerStateAsPos() {
        saveSandboxGstin();
        Customer b2c = customers.save(Customer.builder().organization(org)
                .customerCode("B2C-" + org.getId()).name("Walk-in Buyer").build());
        SalesInvoice b2cInv = SalesInvoice.builder().organization(org).invoiceNumber("INV-B2C-" + org.getId())
                .invoiceDate(LocalDate.now()).customer(b2c)
                .subtotal(new BigDecimal("500.00")).taxAmount(new BigDecimal("90.00"))
                .totalAmount(new BigDecimal("590.00")).outstandingAmount(new BigDecimal("590.00"))
                .status(SalesInvoiceStatus.POSTED).build();
        SalesInvoiceItem l = SalesInvoiceItem.builder().description("Spare").unitOfMeasure("NOS")
                .quantity(BigDecimal.ONE).unitPrice(new BigDecimal("500.00")).lineAmount(new BigDecimal("500.00")).build();
        l.setTaxableAmount(new BigDecimal("500.00"));
        l.setGstPercent(new BigDecimal("18.00"));
        l.setCgstAmount(new BigDecimal("45.00"));
        l.setSgstAmount(new BigDecimal("45.00"));
        l.setIgstAmount(BigDecimal.ZERO);
        b2cInv.addItem(l);
        invoices.save(b2cInv);

        Map<String, Object> gstr1 = gstComplianceService.exportGstr1(org.getId(), YearMonth.now().toString());
        List<Map<String, Object>> b2b = (List<Map<String, Object>>) gstr1.get("b2b");
        assertEquals(1, b2b.size());
        assertTrue(b2b.stream().noneMatch(e -> "URP".equals(e.get("ctin"))));
        List<Map<String, Object>> b2bInv = (List<Map<String, Object>>) b2b.get(0).get("inv");
        assertEquals("27", b2bInv.get(0).get("pos"));

        List<Map<String, Object>> b2cs = (List<Map<String, Object>>) gstr1.get("b2cs");
        assertEquals(1, b2cs.size());
        assertEquals(0, new BigDecimal("500.00").compareTo((BigDecimal) b2cs.get(0).get("txval")));
        assertEquals(SELLER_GSTIN, gstr1.get("gstin"));
    }

    @Test
    void returnsExportRequiresConfiguredSellerGstin() {
        assertThrows(IllegalArgumentException.class,
                () -> gstComplianceService.exportGstr1(org.getId(), YearMonth.now().toString()));
        assertThrows(IllegalArgumentException.class,
                () -> gstComplianceService.exportGstr3b(org.getId(), YearMonth.now().toString()));
    }

    @Test
    void gspBaseUrlMustBeHttpsOnAllowlistedHost() {
        assertThrows(IllegalArgumentException.class, () -> gstComplianceService.saveGspConfig(org.getId(),
                new GstComplianceService.SaveGspConfigRequest("CLEARTAX", "PRODUCTION", "http://169.254.169.254", "id", "s", SELLER_GSTIN)));
        assertThrows(IllegalArgumentException.class, () -> gstComplianceService.saveGspConfig(org.getId(),
                new GstComplianceService.SaveGspConfigRequest("CLEARTAX", "PRODUCTION", "https://evil.example.com", "id", "s", SELLER_GSTIN)));
        assertEquals("https://api.cleartax.in", gstComplianceService.saveGspConfig(org.getId(),
                new GstComplianceService.SaveGspConfigRequest("CLEARTAX", "SANDBOX", "https://api.cleartax.in", "id", "s", SELLER_GSTIN)).apiBaseUrl());
    }

    @Test
    void productionWithoutLiveProviderRefusesSandboxIrn() {
        gstComplianceService.saveGspConfig(org.getId(),
                new GstComplianceService.SaveGspConfigRequest("SANDBOX", "PRODUCTION", null, null, null, SELLER_GSTIN));
        assertThrows(IllegalArgumentException.class,
                () -> gstComplianceService.generateEinvoice(org.getId(), postedInvoice.getId()));
    }

    @Test
    void sandboxIrnIsLabelledAndCancelBlockedAfter24Hours() {
        SalesInvoiceResponse gen = gstComplianceService.generateEinvoice(org.getId(), postedInvoice.getId());
        assertTrue(gen.signedQrCode().startsWith(SandboxGstGspClient.SANDBOX_QR_PREFIX));
        assertTrue(Long.parseLong(gen.ackNumber()) > 0);

        SalesInvoice stored = invoices.findById(postedInvoice.getId()).orElseThrow();
        stored.setAckDate(LocalDateTime.now().minusHours(25));
        invoices.saveAndFlush(stored);
        assertThrows(IllegalArgumentException.class,
                () -> gstComplianceService.cancelEinvoice(org.getId(), postedInvoice.getId(), "Late"));
    }

    @Test
    void gspClientSecretIsEncryptedAtRest() {
        gstComplianceService.saveGspConfig(org.getId(),
                new GstComplianceService.SaveGspConfigRequest("SANDBOX", "SANDBOX", null, "id", "super-secret-value", SELLER_GSTIN));
        entityManager.flush();
        entityManager.clear();
        String raw = jdbc.queryForObject("SELECT client_secret FROM gst_gsp_configs WHERE organization_id = ?",
                String.class, org.getId());
        assertNotNull(raw);
        assertFalse(raw.contains("super-secret-value"));
        assertEquals("super-secret-value", gspConfigs.findByOrganizationId(org.getId()).orElseThrow().getClientSecret());
    }

    @Test
    void einvoiceGeneratePdfAndCancelLifecycle() {
        SalesInvoiceResponse gen = gstComplianceService.generateEinvoice(org.getId(), postedInvoice.getId());
        assertEquals("GENERATED", gen.einvoiceStatus());
        assertNotNull(gen.irn());
        assertEquals(64, gen.irn().length());
        assertNotNull(gen.ackNumber());
        assertNotNull(gen.signedQrCode());

        byte[] pdf = salesInvoiceService.generateInvoicePdf(org.getId(), postedInvoice.getId());
        assertNotNull(pdf);
        assertTrue(pdf.length > 500);

        SalesInvoiceResponse cancelled = gstComplianceService.cancelEinvoice(org.getId(), postedInvoice.getId(), "Duplicate entry");
        assertEquals("CANCELLED", cancelled.einvoiceStatus());
    }

    @Test
    void ewayBillGenerationStoresNumberAndValidity() {
        DispatchOrderResponse res = gstComplianceService.generateEwayBill(
                org.getId(),
                postedDispatch.getId(),
                new GstComplianceService.GenerateEwayBillRequest("27TRANS1234F1Z2", "MH12AB1234", 350)
        );
        assertNotNull(res.ewayBillNumber());
        assertEquals(12, res.ewayBillNumber().length());
        assertNotNull(res.ewayBillValidUntil());
        assertEquals("27TRANS1234F1Z2", res.transporterId());
    }

    @Test
    @SuppressWarnings("unchecked")
    void gstr1AndGstr3bExportStructure() {
        saveSandboxGstin();
        String month = YearMonth.now().toString();
        Map<String, Object> gstr1 = gstComplianceService.exportGstr1(org.getId(), month);
        assertNotNull(gstr1.get("gstin"));
        assertNotNull(gstr1.get("fp"));
        List<Map<String, Object>> b2b = (List<Map<String, Object>>) gstr1.get("b2b");
        assertEquals(1, b2b.size());
        assertEquals("27AAECA1234F1Z5", b2b.get(0).get("ctin"));

        Map<String, Object> hsn = (Map<String, Object>) gstr1.get("hsn");
        List<Map<String, Object>> hsnData = (List<Map<String, Object>>) hsn.get("data");
        assertEquals(1, hsnData.size());
        assertEquals("8483", hsnData.get(0).get("hsn_sc"));

        Map<String, Object> gstr3b = gstComplianceService.exportGstr3b(org.getId(), month);
        assertNotNull(gstr3b.get("sup_details"));
        assertNotNull(gstr3b.get("itc_elg"));
    }
}
