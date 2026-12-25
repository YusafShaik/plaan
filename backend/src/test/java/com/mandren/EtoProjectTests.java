package com.mandren;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.BillingMilestoneRequest;
import com.mandren.dto.request.CreateEngineeringProjectRequest;
import com.mandren.dto.request.CreateCustomerReceiptRequest;
import com.mandren.dto.request.CreateItemRequest;
import com.mandren.dto.request.LinkOrderToProjectRequest;
import com.mandren.dto.request.WbsTaskRequest;
import com.mandren.dto.response.EngineeringProjectResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.EtoProjectService;
import com.mandren.service.CustomerReceiptService;
import com.mandren.service.ItemService;
import com.mandren.service.SalesCreditNoteService;
import com.mandren.service.SalesInvoiceService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class EtoProjectTests {
    @Autowired private OrganizationRepository organizations;
    @Autowired private CustomerRepository customers;
    @Autowired private SupplierRepository suppliers;
    @Autowired private SalesOrderRepository salesOrders;
    @Autowired private PurchaseOrderRepository purchaseOrders;
    @Autowired private ProductionOrderRepository productionOrders;
    @Autowired private StockMovementRepository stockMovements;
    @Autowired private WarehouseRepository warehouses;
    @Autowired private ItemRepository items;
    @Autowired private ItemService itemService;
    @Autowired private BomRepository boms;
    @Autowired private SalesInvoiceRepository invoices;
    @Autowired private EtoProjectService projects;
    @Autowired private SalesInvoiceService salesInvoices;
    @Autowired private CustomerReceiptService receipts;
    @Autowired private SalesCreditNoteService credits;

    private Organization org;
    private Customer customer;
    private LocalDate today;

    @BeforeEach
    void setup() {
        org = organizations.save(Organization.builder().name("ETO test").slug("eto-" + UUID.randomUUID())
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());
        customer = customers.save(Customer.builder().organization(org).customerCode("CUSTOMER")
                .name("Panel buyer").billingAddress("Pune").taxId("27AAACB1234F1Z5").build());
        today = LocalDate.now();
    }

    @Test
    void rollsUpWbsBudgetsAndLinkedProductionAndProcurementCosts() {
        Long orgId = org.getId();
        Long projectId = createProject().id();
        Long root = projects.addWbsTask(orgId, projectId,
                new WbsTaskRequest(null, "1", "Fabrication", new BigDecimal("40"), null, null, null))
                .wbsTasks().getFirst().id();
        Long leaf = projects.addWbsTask(orgId, projectId,
                new WbsTaskRequest(root, "1.1", "Motor assembly", new BigDecimal("100"), null, null, null))
                .wbsTasks().getLast().id();

        Warehouse warehouse = warehouses.save(Warehouse.builder().organization(org).warehouseCode("PLANT")
                .name("Plant").build());
        Supplier supplier = suppliers.save(Supplier.builder().organization(org).supplierCode("MOTORS")
                .name("Motor supplier").build());
        Long itemId = itemService.createItem(orgId, new CreateItemRequest(
                "MOTOR", "Motor", null, "Finished Goods", null, null, "Nos", null, true)).id();
        Item item = items.getReferenceById(itemId);
        Bom bom = boms.save(Bom.builder().organization(org).bomCode("MOTOR-BOM").product(item)
                .unitOfMeasure("Nos").build());
        PurchaseOrder purchase = PurchaseOrder.builder().organization(org).supplier(supplier)
                .receivingWarehouse(warehouse).poNumber("PO-ETO").orderDate(today)
                .status(PurchaseOrderStatus.ISSUED).subtotal(new BigDecimal("100")).build();
        PurchaseOrderItem line = PurchaseOrderItem.builder().purchaseOrder(purchase).item(item)
                .unitOfMeasure("Nos").quantity(BigDecimal.valueOf(2)).unitPrice(new BigDecimal("50"))
                .lineAmount(new BigDecimal("100")).build();
        line.setTaxableAmount(new BigDecimal("100"));
        purchase.getItems().add(line);
        purchaseOrders.save(purchase);
        var sale = salesOrders.save(SalesOrder.builder().organization(org).customer(customer)
                .dispatchWarehouse(warehouse).orderNumber("SO-ETO").orderDate(today).build());
        var production = productionOrders.save(ProductionOrder.builder().organization(org).bom(bom).product(item)
                .sourceWarehouse(warehouse).finishedGoodsWarehouse(warehouse).orderNumber("MO-ETO")
                .orderDate(today).productionQuantity(BigDecimal.ONE).unitOfMeasure("Nos")
                .status(ProductionOrderStatus.IN_PROGRESS).build());
        stockMovements.save(StockMovement.builder().organization(org).productionOrder(production)
                .item(item).warehouse(warehouse).movementType("MATERIAL_ISSUE").movementDate(today)
                .referenceNumber("ISSUE-ETO").unitOfMeasure("Nos").quantity(BigDecimal.ONE)
                .unitCost(new BigDecimal("85")).totalValue(new BigDecimal("85")).build());

        projects.linkOrderToProject(orgId, projectId, new LinkOrderToProjectRequest("PRODUCTION_ORDER", production.getId(), leaf));
        projects.linkOrderToProject(orgId, projectId, new LinkOrderToProjectRequest("PURCHASE_ORDER", purchase.getId(), leaf));
        var result = projects.linkOrderToProject(orgId, projectId, new LinkOrderToProjectRequest("SALES_ORDER", sale.getId(), leaf));

        assertEquals(3, result.linkedOrderCount());
        assertTrue(result.linkedOrders().stream().allMatch(link -> link.wbsTaskId().equals(leaf)));
        assertEquals(new BigDecimal("140.00"), result.totalBudgetCost());
        assertEquals(new BigDecimal("85.00"), result.actualMoCost());
        assertEquals(new BigDecimal("100.00"), result.committedPoSpend());
        assertEquals(new BigDecimal("81.50"), result.projectedMarginPercent());
        assertEquals(new BigDecimal("140.00"), result.wbsTasks().getFirst().rolledUpBudgetCost());
        assertEquals(new BigDecimal("85.00"), result.wbsTasks().getFirst().actualCost());
        assertEquals(1, result.wbsTasks().getLast().depth());
        assertEquals(0, production.getTotalActualCost().signum());
    }

    @Test
    void billsMilestoneOnceAndKeepsTheInvoiceUsableInFinance() {
        Long orgId = org.getId();
        Long projectId = createProject().id();
        var scheduled = projects.addMilestone(orgId, projectId,
                new BillingMilestoneRequest(null, null, "Advance payment", new BigDecimal("30"),
                        null, new BigDecimal("18"), "998314", today.plusDays(7)));
        Long milestoneId = scheduled.milestones().getFirst().id();

        var invoice = projects.completeAndBillMilestone(orgId, projectId, milestoneId, true);
        var retry = projects.completeAndBillMilestone(orgId, projectId, milestoneId, true);

        assertEquals(invoice.id(), retry.id());
        assertEquals(SalesInvoiceStatus.POSTED, invoice.status());
        assertNull(invoice.dispatchOrderId());
        assertEquals(new BigDecimal("300.00"), invoice.subtotal());
        assertEquals(new BigDecimal("54.00"), invoice.taxAmount());
        assertEquals(new BigDecimal("354.00"), invoice.outstandingAmount());
        assertEquals("998314", invoice.items().getFirst().hsnCode());
        assertTrue(salesInvoices.generateInvoicePdf(orgId, invoice.id()).length > 0);
        assertEquals(invoice.id(), salesInvoices.getSalesInvoices(orgId, invoice.invoiceNumber(),
                SalesInvoiceStatus.POSTED, PageRequest.of(0, 10)).content().getFirst().id());
        assertTrue(credits.getInvoiceDetailsForCredit(orgId, invoice.id()).items().isEmpty());
        assertEquals(1, invoices.findByOrganizationIdAndProjectIdOrderByIdAsc(orgId, projectId).size());
        var refreshed = projects.getProject(orgId, projectId);
        assertEquals(invoice.invoiceNumber(), refreshed.milestones().getFirst().salesInvoiceNumber());
        assertEquals(new BigDecimal("300.00"), refreshed.billedToDate());
        var receipt = receipts.createReceipt(orgId, new CreateCustomerReceiptRequest(null, today, invoice.id(),
                new BigDecimal("100"), PaymentMethod.BANK_TRANSFER, null, null, CustomerReceiptStatus.POSTED));
        assertTrue(receipts.generateReceiptPdf(orgId, receipt.id()).length > 0);
    }

    @Test
    void rejectsUsingATaskFromAnotherProject() {
        Long first = createProject().id();
        Long second = createProject().id();
        Long task = projects.addWbsTask(org.getId(), first,
                new WbsTaskRequest(null, "1", "Design", null, null, null, null)).wbsTasks().getFirst().id();
        assertThrows(ResourceNotFoundException.class, () -> projects.addWbsTask(org.getId(), second,
                new WbsTaskRequest(task, "1.1", "Drawings", null, null, null, null)));
    }

    private EngineeringProjectResponse createProject() {
        return projects.createProject(org.getId(), new CreateEngineeringProjectRequest(null, "Panel line",
                customer.getId(), new BigDecimal("1000"), today, null, null, null, List.of(), List.of()));
    }
}
