package com.mandren;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.entity.*;
import com.mandren.repository.*;
import com.mandren.service.AiCopilotService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class AiCopilotTests {

    @Autowired private OrganizationRepository organizations;
    @Autowired private WarehouseRepository warehouses;
    @Autowired private SupplierRepository suppliers;
    @Autowired private CustomerRepository customers;
    @Autowired private PurchaseOrderRepository purchaseOrders;
    @Autowired private SalesInvoiceRepository salesInvoices;
    @Autowired private AiCopilotService aiCopilotService;

    private Organization org1, org2;

    @BeforeEach
    void setUp() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        org1 = organizations.save(Organization.builder().name("AI Org 1 " + s).slug("ai1-" + s)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());
        org2 = organizations.save(Organization.builder().name("AI Org 2 " + s).slug("ai2-" + s)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());

        Warehouse wh1 = warehouses.save(Warehouse.builder().organization(org1).warehouseCode("WH1-" + s).name("WH1").build());
        Supplier sup1 = suppliers.save(Supplier.builder().organization(org1).supplierCode("SUP1-" + s).name("Late Vendor").build());
        Customer cust1 = customers.save(Customer.builder().organization(org1).customerCode("C1-" + s).name("Overdue Buyer").build());

        purchaseOrders.save(PurchaseOrder.builder().organization(org1).supplier(sup1).receivingWarehouse(wh1)
                .poNumber("PO-LATE-" + s).orderDate(LocalDate.now().minusDays(20))
                .expectedDeliveryDate(LocalDate.now().minusDays(5))
                .currency("INR").totalAmount(new BigDecimal("12000.00"))
                .status(PurchaseOrderStatus.ISSUED).build());

        salesInvoices.save(SalesInvoice.builder().organization(org1).customer(cust1)
                .invoiceNumber("INV-LATE-" + s).invoiceDate(LocalDate.now().minusDays(45))
                .paymentDueDate(LocalDate.now().minusDays(15))
                .subtotal(new BigDecimal("8000.00")).taxAmount(BigDecimal.ZERO)
                .totalAmount(new BigDecimal("8000.00")).outstandingAmount(new BigDecimal("8000.00"))
                .status(SalesInvoiceStatus.POSTED).build());
    }

    @Test
    void detectsAnomaliesAndEnforcesStrictTenantIsolation() {
        List<AiCopilotService.AnomalyAlert> org1Alerts = aiCopilotService.detectAnomalies(org1.getId());
        assertTrue(org1Alerts.stream().anyMatch(a -> "LEAD_TIME_DRIFT".equals(a.category())));
        assertTrue(org1Alerts.stream().anyMatch(a -> "MARGIN_EROSION".equals(a.category())));

        List<AiCopilotService.AnomalyAlert> org2Alerts = aiCopilotService.detectAnomalies(org2.getId());
        assertTrue(org2Alerts.isEmpty());

        AiCopilotService.CopilotAnswer supplierAnswer = aiCopilotService.query(org1.getId(), "Which suppliers have overdue delivery?");
        assertEquals(1, supplierAnswer.citations().size());

        AiCopilotService.CopilotAnswer org2Answer = aiCopilotService.query(org2.getId(), "Which suppliers have overdue delivery?");
        assertTrue(org2Answer.citations().isEmpty());
    }

    @Test
    void routesByWholeWordsNotSubstrings() {
        AiCopilotService.CopilotAnswer answer = aiCopilotService.query(org1.getId(), "Which suppliers delivered late this month?");
        assertEquals(1, answer.citations().size());
        assertEquals("PURCHASE_ORDER", answer.citations().get(0).type());
    }
}
