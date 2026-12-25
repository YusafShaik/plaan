package com.mandren;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import com.mandren.controller.PortalAdminController;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.entity.*;
import com.mandren.repository.*;
import com.mandren.service.PortalService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class ExternalPortalTests {

    @Autowired private OrganizationRepository organizations;
    @Autowired private WarehouseRepository warehouses;
    @Autowired private SupplierRepository suppliers;
    @Autowired private CustomerRepository customers;
    @Autowired private PurchaseOrderRepository purchaseOrders;
    @Autowired private SalesInvoiceRepository salesInvoices;
    @Autowired private PortalService portalService;
    @Autowired private PurchaseRequisitionRepository requisitions;
    @Autowired private SupplierRfqRepository rfqs;
    @Autowired private QuotationRepository quotations;
    @Autowired private PortalAdminController portalAdminController;

    private Organization org1, org2;
    private Supplier vendorA, vendorB;
    private Customer customerA, customerB;
    private SalesInvoice invCustomerA, invCustomerB;

    @BeforeEach
    void setUp() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        org1 = organizations.save(Organization.builder().name("Org 1 " + s).slug("o1-" + s)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());
        org2 = organizations.save(Organization.builder().name("Org 2 " + s).slug("o2-" + s)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());

        vendorA = suppliers.save(Supplier.builder().organization(org1).supplierCode("VA-" + s).name("Vendor A").build());
        vendorB = suppliers.save(Supplier.builder().organization(org1).supplierCode("VB-" + s).name("Vendor B").build());

        customerA = customers.save(Customer.builder().organization(org1).customerCode("CA-" + s).name("Customer A").build());
        customerB = customers.save(Customer.builder().organization(org2).customerCode("CB-" + s).name("Customer B").build());

        Warehouse wh1 = warehouses.save(Warehouse.builder().organization(org1).warehouseCode("WH-" + s).name("Main").build());
        purchaseOrders.save(PurchaseOrder.builder().organization(org1).supplier(vendorA).receivingWarehouse(wh1)
                .poNumber("PO-A-" + s).orderDate(LocalDate.now()).currency("INR")
                .totalAmount(new BigDecimal("5000.00")).status(PurchaseOrderStatus.ISSUED).build());
        purchaseOrders.save(PurchaseOrder.builder().organization(org1).supplier(vendorB).receivingWarehouse(wh1)
                .poNumber("PO-B-" + s).orderDate(LocalDate.now()).currency("INR")
                .totalAmount(new BigDecimal("9000.00")).status(PurchaseOrderStatus.ISSUED).build());

        invCustomerA = salesInvoices.save(SalesInvoice.builder().organization(org1).customer(customerA)
                .invoiceNumber("INV-A-" + s).invoiceDate(LocalDate.now())
                .subtotal(new BigDecimal("1000.00")).taxAmount(BigDecimal.ZERO)
                .totalAmount(new BigDecimal("1000.00")).outstandingAmount(new BigDecimal("1000.00"))
                .status(SalesInvoiceStatus.POSTED).build());
        invCustomerB = salesInvoices.save(SalesInvoice.builder().organization(org2).customer(customerB)
                .invoiceNumber("INV-B-" + s).invoiceDate(LocalDate.now())
                .subtotal(new BigDecimal("2000.00")).taxAmount(BigDecimal.ZERO)
                .totalAmount(new BigDecimal("2000.00")).outstandingAmount(new BigDecimal("2000.00"))
                .status(SalesInvoiceStatus.POSTED).build());
    }

    @Test
    @SuppressWarnings("unchecked")
    void vendorTokenIsStrictlyIsolatedToOwnSupplierAndBlockedFromCustomerPortal() {
        var token = portalService.createToken(org1.getId(),
                new PortalService.CreatePortalTokenRequest(PortalType.VENDOR, vendorA.getId(), "Vendor A link", 7));

        Map<String, Object> dash = portalService.getVendorDashboard(token.rawToken());
        assertEquals("Vendor A", dash.get("supplierName"));
        List<Map<String, Object>> pos = (List<Map<String, Object>>) dash.get("purchaseOrders");
        assertEquals(1, pos.size());
        assertTrue(pos.get(0).get("orderNumber").toString().startsWith("PO-A-"));

        assertThrows(AccessDeniedException.class, () -> portalService.getCustomerDashboard(token.rawToken()));

        portalService.revokeToken(org1.getId(), token.id());
        assertThrows(AccessDeniedException.class, () -> portalService.getVendorDashboard(token.rawToken()));
    }

    @Test
    @SuppressWarnings("unchecked")
    void customerTokenIsStrictlyIsolatedAcrossTenantsAndParties() {
        var tokenA = portalService.createToken(org1.getId(),
                new PortalService.CreatePortalTokenRequest(PortalType.CUSTOMER, customerA.getId(), "Cust A link", 7));

        Map<String, Object> dash = portalService.getCustomerDashboard(tokenA.rawToken());
        assertEquals("Customer A", dash.get("customerName"));
        List<Map<String, Object>> invs = (List<Map<String, Object>>) dash.get("invoices");
        assertEquals(1, invs.size());

        byte[] ownPdf = portalService.downloadCustomerInvoicePdf(tokenA.rawToken(), invCustomerA.getId());
        assertTrue(ownPdf.length > 500);

        assertThrows(AccessDeniedException.class,
                () -> portalService.downloadCustomerInvoicePdf(tokenA.rawToken(), invCustomerB.getId()));
    }

    @Test
    @SuppressWarnings("unchecked")
    void vendorSeesOnlyRfqsTheyWereInvitedTo() {
        Warehouse wh = warehouses.save(Warehouse.builder().organization(org1).warehouseCode("WR-" + vendorA.getId()).name("RFQ WH").build());
        PurchaseRequisition pr = requisitions.save(PurchaseRequisition.builder().organization(org1)
                .prNumber("PR-" + vendorA.getId()).requestedBy("buyer").receivingWarehouse(wh).build());
        SupplierRfq rfqForB = SupplierRfq.builder().organization(org1).requisition(pr)
                .rfqNumber("RFQ-B-" + vendorB.getId()).title("Only for B").issueDate(LocalDate.now()).build();
        rfqForB.getVendors().add(SupplierRfqVendor.builder().rfq(rfqForB).supplier(vendorB).build());
        rfqs.save(rfqForB);

        var tokenA = portalService.createToken(org1.getId(),
                new PortalService.CreatePortalTokenRequest(PortalType.VENDOR, vendorA.getId(), "A", 7));
        var tokenB = portalService.createToken(org1.getId(),
                new PortalService.CreatePortalTokenRequest(PortalType.VENDOR, vendorB.getId(), "B", 7));

        assertTrue(((List<?>) portalService.getVendorDashboard(tokenA.rawToken()).get("rfqs")).isEmpty());
        List<Map<String, Object>> bRfqs = (List<Map<String, Object>>) portalService.getVendorDashboard(tokenB.rawToken()).get("rfqs");
        assertEquals(1, bRfqs.size());
    }

    @Test
    void customerCanOnlyRespondToSentQuotations() {
        Quotation converted = quotations.save(Quotation.builder().organization(org1).customer(customerA)
                .quoteNumber("Q-C-" + customerA.getId()).quoteDate(LocalDate.now()).status(QuotationStatus.CONVERTED).build());
        Quotation sent = quotations.save(Quotation.builder().organization(org1).customer(customerA)
                .quoteNumber("Q-S-" + customerA.getId()).quoteDate(LocalDate.now()).status(QuotationStatus.SENT).build());
        var token = portalService.createToken(org1.getId(),
                new PortalService.CreatePortalTokenRequest(PortalType.CUSTOMER, customerA.getId(), "A", 7));

        assertThrows(IllegalArgumentException.class,
                () -> portalService.respondToQuotation(token.rawToken(), converted.getId(), false));
        assertEquals("ACCEPTED", portalService.respondToQuotation(token.rawToken(), sent.getId(), true).get("status"));
    }

    @Test
    void portalTokenAdminEndpointsRejectNonAdmins() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "operator", "n/a", List.of(new SimpleGrantedAuthority("ROLE_OPERATOR"))));
        try {
            assertThrows(AccessDeniedException.class, () -> portalAdminController.list(null));
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}
