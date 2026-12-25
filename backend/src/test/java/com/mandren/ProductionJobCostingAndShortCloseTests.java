package com.mandren;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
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

@SpringBootTest
@Transactional
class ProductionJobCostingAndShortCloseTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository orgConfigRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private ItemService itemService;
    @Autowired private CustomerService customerService;
    @Autowired private OpeningStockService openingStockService;
    @Autowired private BomService bomService;
    @Autowired private WorkCenterService workCenterService;
    @Autowired private RoutingService routingService;
    @Autowired private SalesOrderService salesOrderService;
    @Autowired private ProductionOrderService productionOrderService;
    @Autowired private MaterialIssueService materialIssueService;
    @Autowired private MaterialConsumptionService materialConsumptionService;
    @Autowired private ProductionReceiptService productionReceiptService;
    @Autowired private ProductionJobCostingService productionJobCostingService;
    @Autowired private InventoryValuationService inventoryValuationService;

    private Organization org;
    private WarehouseResponse wh;
    private ItemResponse fgProduct;
    private ItemResponse rawMaterial;
    private CustomerResponse customer;

    @BeforeEach
    void setUp() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        org = organizationRepository.save(Organization.builder()
                .name("Job Cost Org " + s)
                .slug("job-cost-" + s)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .valuationMethod(ValuationMethod.FIFO)
                .active(true)
                .build());
        orgConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(Set.of("MANUFACTURING", "INVENTORY", "SALES", "MASTER_DATA"))
                .flowPolicies(OrganizationConfig.FlowPolicies.builder()
                        .incomingQcRequired(false)
                        .finishedGoodsQcRequired(false)
                        .build())
                .build());

        wh = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-JC-" + s, "Main Shop", "BLR", "Plant", true));
        fgProduct = itemService.createItem(org.getId(), new CreateItemRequest(
                "FG-JC-" + s, "Gear Shaft", null, "Finished Goods", null, null, "Nos", "Shaft", true));
        rawMaterial = itemService.createItem(org.getId(), new CreateItemRequest(
                "RM-JC-" + s, "Alloy Bar", null, "Raw Material", null, null, "kg", "Alloy", true));
        customer = customerService.createCustomer(org.getId(), new CreateCustomerRequest(
                null, "Auto Corp " + s, null, null, null, null, null, null, true));

        // Opening stock: 200 kg @ 50.00 / kg = 10,000
        openingStockService.createOpeningStock(org.getId(), CreateOpeningStockRequest.builder()
                .warehouseId(wh.id())
                .openingDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(new OpeningStockItemRequest(
                        rawMaterial.id(), new BigDecimal("200.000"), null, null, new BigDecimal("50.00"))))
                .build());

        // BOM: 1 kg raw per 1 Gear Shaft
        bomService.createBom(org.getId(), CreateBomRequest.builder()
                .bomCode("BOM-JC-" + s)
                .productId(fgProduct.id())
                .outputQuantity(BigDecimal.ONE)
                .items(List.of(BomItemRequest.builder()
                        .materialId(rawMaterial.id())
                        .quantity(BigDecimal.ONE)
                        .build()))
                .saveAndActivate(true)
                .build());

        // Work Center with hourlyRate = 600.00/hr, overheadRatePerHour = 300.00/hr -> 0.6 min/unit = 1 hr for 100 units
        WorkCenterResponse wc = workCenterService.create(org.getId(), new CreateWorkCenterRequest(
                null, "CNC Lathe " + s, "CNC", new BigDecimal("600.00"), new BigDecimal("300.00")));

        // Routing: 0.6 min per unit * 100 units = 60.00 standardMinutes = 1.0 hour
        routingService.create(org.getId(), new CreateRoutingRequest(
                null, fgProduct.id(), "Machining", true,
                List.of(new RoutingOperationRequest(1, "Turning", wc.id(), new BigDecimal("0.60"), null))));
    }

    @Test
    void fullJobCostingOperationGateShortCloseFgValuationAndMarginReport() {
        // 1. Linked Sales Order: 100 Gear Shafts @ 200.00 each (revenue on 95 = 19,000.00)
        SalesOrderResponse so = salesOrderService.createSalesOrder(org.getId(), new CreateSalesOrderRequest(
                null, customer.id(), wh.id(), LocalDate.now(), LocalDate.now().plusDays(7),
                "SO-JC", null, null, null, SalesOrderStatus.CONFIRMED,
                List.of(new SalesOrderItemRequest(null, fgProduct.id(), new BigDecimal("100.000"), new BigDecimal("200.00")))
        ));
        SalesOrderItemResponse soLine = so.items().get(0);

        ProductionOrderResponse mo = productionOrderService.createLinkedMtoProductionOrder(
                org.getId(), so.id(), soLine.id(),
                new CreateMtoProductionOrderRequest(new BigDecimal("100.0000"), wh.id(), wh.id(), null, null, null, true)
        );
        // Planned material = 100 * 50 = 5,000.00; Planned labor = 60 min / 60 * 600 = 600.00
        Assertions.assertEquals(0, new BigDecimal("5000.00").compareTo(mo.getPlannedMaterialCost()));
        Assertions.assertEquals(0, new BigDecimal("600.00").compareTo(mo.getPlannedLaborCost()));

        // 2. Issue 100 kg raw material @ 50 = 5,000.00, consume 100 kg, receive 95 good shafts
        materialIssueService.createMaterialIssue(org.getId(), CreateMaterialIssueRequest.builder()
                .productionOrderId(mo.getId())
                .issueDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(MaterialIssueItemRequest.builder()
                        .materialId(rawMaterial.id())
                        .issueQuantity(new BigDecimal("100.000"))
                        .build()))
                .build());

        materialConsumptionService.createMaterialConsumption(org.getId(), CreateMaterialConsumptionRequest.builder()
                .productionOrderId(mo.getId())
                .consumptionDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(MaterialConsumptionItemRequest.builder()
                        .materialId(rawMaterial.id())
                        .consumedQuantity(new BigDecimal("100.000"))
                        .build()))
                .build());

        productionReceiptService.createProductionReceipt(org.getId(), CreateProductionReceiptRequest.builder()
                .productionOrderId(mo.getId())
                .receiptDate(LocalDate.now())
                .receiptQuantity(new BigDecimal("95.0000"))
                .postImmediately(true)
                .build());

        // 3. Attempting normal completion fails because routing operation is still PENDING
        Assertions.assertThrows(IllegalStateException.class, () ->
                productionOrderService.completeProductionOrder(org.getId(), mo.getId(), "op@plaan.si"));

        // 4. Complete the routing operation -> Labor = 600.00, Overhead = 300.00
        Long opId = mo.getOperations().get(0).id();
        ProductionOrderResponse afterOp = productionOrderService.completeOperation(org.getId(), mo.getId(), opId, "op@plaan.si");
        Assertions.assertEquals(0, new BigDecimal("600.00").compareTo(afterOp.getActualLaborCost()));
        Assertions.assertEquals(0, new BigDecimal("300.00").compareTo(afterOp.getOverheadCost()));

        // 5. Attempting completion without shortClose still fails when pending > 0
        Assertions.assertThrows(IllegalStateException.class, () ->
                productionOrderService.completeProductionOrder(org.getId(), mo.getId(), "op@plaan.si"));

        // Short-close without scrap reason fails
        Assertions.assertThrows(IllegalArgumentException.class, () ->
                productionOrderService.completeProductionOrder(org.getId(), mo.getId(),
                        new CompleteProductionOrderRequest(true, new BigDecimal("5"), "   ", false), "mgr@plaan.si"));

        // 6. Short-close with scrapQuantity = 5 & scrapReason succeeds
        ProductionOrderResponse completed = productionOrderService.completeProductionOrder(
                org.getId(), mo.getId(),
                new CompleteProductionOrderRequest(true, new BigDecimal("5"), "Machining runout scrap", false),
                "mgr@plaan.si");

        Assertions.assertEquals(ProductionOrderStatus.COMPLETED, completed.getStatus());
        Assertions.assertTrue(completed.isShortClosed());
        Assertions.assertEquals(0, new BigDecimal("5.0000").compareTo(completed.getScrapQuantity()));
        Assertions.assertEquals("Machining runout scrap", completed.getScrapReason());

        // Total actual cost = 5,000 + 600 + 300 = 5,900.00 across 95 good units = 62.1053 / unit
        Assertions.assertEquals(0, new BigDecimal("5000.00").compareTo(completed.getActualMaterialCost()));
        Assertions.assertEquals(0, new BigDecimal("600.00").compareTo(completed.getActualLaborCost()));
        Assertions.assertEquals(0, new BigDecimal("300.00").compareTo(completed.getOverheadCost()));
        Assertions.assertEquals(0, new BigDecimal("5900.00").compareTo(completed.getTotalActualCost()));
        Assertions.assertEquals(0, new BigDecimal("62.1053").compareTo(completed.getUnitManufacturedCost()));

        // 7. Verify FG Inventory Valuation layer absorbed the exact 5,900.00 (62.1053 * 95 = 5,900.00)
        InventoryValuationReportResponse valReport = inventoryValuationService.getValuationReport(org.getId(), wh.id(), null, fgProduct.itemCode());
        Assertions.assertEquals(1, valReport.items().size());
        Assertions.assertEquals(0, new BigDecimal("62.1053").compareTo(valReport.items().get(0).weightedUnitCost()));
        Assertions.assertEquals(0, new BigDecimal("5900.00").compareTo(valReport.items().get(0).totalValue()));

        // 8. Verify Short-Closed MO can be formally Closed
        ProductionOrderResponse closed = productionOrderService.closeProductionOrder(
                org.getId(), mo.getId(), new CloseProductionOrderRequest("Approved short-close"), "mgr@plaan.si");
        Assertions.assertEquals(ProductionOrderStatus.CLOSED, closed.getStatus());

        // 9. Verify Job Costing Report & Linked Sales Margin %
        // Sales revenue for 95 good units @ 200 = 19,000.00; margin = 19,000 - 5,900 = 13,100.00 (68.95%)
        List<JobCostingReportRowResponse> report = productionJobCostingService.getJobCostingReport(org.getId(), null, null, null);
        Assertions.assertEquals(1, report.size());
        JobCostingReportRowResponse row = report.get(0);
        Assertions.assertEquals(so.orderNumber(), row.salesOrderNumber());
        Assertions.assertEquals(0, new BigDecimal("300.00").compareTo(row.totalVariance())); // 5900 - 5600
        Assertions.assertEquals(0, new BigDecimal("19000.00").compareTo(row.salesRevenue()));
        Assertions.assertEquals(0, new BigDecimal("13100.00").compareTo(row.grossMarginAmount()));
        Assertions.assertEquals(0, new BigDecimal("68.95").compareTo(row.grossMarginPercent()));
    }
}
