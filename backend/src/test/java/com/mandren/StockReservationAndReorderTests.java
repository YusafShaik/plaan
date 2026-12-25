package com.mandren;

import org.junit.jupiter.api.Assertions;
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
import java.util.UUID;
import java.util.concurrent.*;

@SpringBootTest
class StockReservationAndReorderTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository orgConfigRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private ItemService itemService;
    @Autowired private SupplierService supplierService;
    @Autowired private CustomerService customerService;
    @Autowired private OpeningStockService openingStockService;
    @Autowired private SalesOrderService salesOrderService;
    @Autowired private DispatchOrderService dispatchOrderService;
    @Autowired private BomService bomService;
    @Autowired private ProductionOrderService productionOrderService;
    @Autowired private MaterialIssueService materialIssueService;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private StockAvailabilityService stockAvailabilityService;
    @Autowired private StockReservationService stockReservationService;
    @Autowired private StockReservationRepository stockReservationRepository;

    private record Fixture(
            Organization org,
            WarehouseResponse wh,
            ItemResponse fgItem,
            ItemResponse rawItem,
            CustomerResponse customer,
            SupplierResponse supplier
    ) {}

    private Fixture createFixture(boolean strict) {
        String s = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("Res Org " + s)
                .slug("res-org-" + s)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());
        orgConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(java.util.Set.of("SALES", "DISPATCH", "INVENTORY", "MANUFACTURING", "PROCUREMENT", "MASTER_DATA"))
                .flowPolicies(OrganizationConfig.FlowPolicies.builder()
                        .incomingQcRequired(false)
                        .finishedGoodsQcRequired(false)
                        .strictStockReservation(strict)
                        .build())
                .build());

        WarehouseResponse wh = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-" + s, "Main Wh", "BLR", "Main", true));
        ItemResponse fg = itemService.createItem(org.getId(), new CreateItemRequest(
                "FG-" + s, "Servo Drive", null, "Finished Goods", null, null, "Nos",
                null, null, null, null, null, "Drive",
                new BigDecimal("25.000"), new BigDecimal("10.000"), new BigDecimal("100.000"), 7,
                true, null));
        ItemResponse raw = itemService.createItem(org.getId(), new CreateItemRequest(
                "RAW-" + s, "Copper Coil", null, "Raw Material", null, null, "kg", "Coil", true));
        CustomerResponse cust = customerService.createCustomer(org.getId(), new CreateCustomerRequest(
                null, "OEM Customer " + s, null, null, null, null, null, null, true));
        SupplierResponse sup = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                null, "Coil Vendor " + s, null, null, null, null, null, true));
        return new Fixture(org, wh, fg, raw, cust, sup);
    }

    @Test
    @Transactional
    void salesOrderConfirmationReservesAndDispatchOrCancelReconciles() {
        Fixture f = createFixture(true);
        openingStockService.createOpeningStock(f.org().getId(), CreateOpeningStockRequest.builder()
                .warehouseId(f.wh().id())
                .openingDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(new OpeningStockItemRequest(
                        f.fgItem().id(), new BigDecimal("50.000"), null, null, new BigDecimal("500.00"))))
                .build());

        // SO-1 confirms 40 units -> Reserved=40, Available=10
        SalesOrderResponse so1 = salesOrderService.createSalesOrder(f.org().getId(), new CreateSalesOrderRequest(
                null, f.customer().id(), f.wh().id(), LocalDate.now(), LocalDate.now().plusDays(5),
                null, null, null, null, SalesOrderStatus.DRAFT,
                List.of(new SalesOrderItemRequest(null, f.fgItem().id(), new BigDecimal("40.000"), new BigDecimal("1000.00")))
        ));
        so1 = salesOrderService.confirmSalesOrder(f.org().getId(), so1.id());

        Assertions.assertEquals(0, new BigDecimal("50.000").compareTo(stockAvailabilityService.getOnHand(f.org().getId(), f.fgItem().id(), f.wh().id())));
        Assertions.assertEquals(0, new BigDecimal("40.000").compareTo(stockAvailabilityService.getReserved(f.org().getId(), f.fgItem().id(), f.wh().id())));
        Assertions.assertEquals(0, new BigDecimal("10.000").compareTo(stockAvailabilityService.getAvailable(f.org().getId(), f.fgItem().id(), f.wh().id())));

        // SO-2 trying to strictly reserve 20 when only 10 available is blocked
        SalesOrderResponse so2 = salesOrderService.createSalesOrder(f.org().getId(), new CreateSalesOrderRequest(
                null, f.customer().id(), f.wh().id(), LocalDate.now(), LocalDate.now().plusDays(5),
                null, null, null, null, SalesOrderStatus.DRAFT,
                List.of(new SalesOrderItemRequest(null, f.fgItem().id(), new BigDecimal("20.000"), new BigDecimal("1000.00")))
        ));
        Long so2Id = so2.id();
        Assertions.assertThrows(IllegalStateException.class, () ->
                salesOrderService.confirmSalesOrder(f.org().getId(), so2Id));

        // Partial dispatch of 25 on SO-1 leaves Reserved=15, OnHand=25, Available=10
        Long so1ItemId = so1.items().get(0).id();
        dispatchOrderService.createDispatchOrder(f.org().getId(), new CreateDispatchOrderRequest(
                null, so1.id(), LocalDate.now(), "Addr", "DTDC", "KA01", "LR1", null, null,
                DispatchOrderStatus.POSTED,
                List.of(new DispatchOrderItemRequest(so1ItemId, f.fgItem().id(), new BigDecimal("25.000")))
        ));
        Assertions.assertEquals(0, new BigDecimal("25.000").compareTo(stockAvailabilityService.getOnHand(f.org().getId(), f.fgItem().id(), f.wh().id())));
        Assertions.assertEquals(0, new BigDecimal("15.000").compareTo(stockAvailabilityService.getReserved(f.org().getId(), f.fgItem().id(), f.wh().id())));
        Assertions.assertEquals(0, new BigDecimal("10.000").compareTo(stockAvailabilityService.getAvailable(f.org().getId(), f.fgItem().id(), f.wh().id())));

        // Dispatch remaining 15 on SO-1 -> reservation FULFILLED, Reserved=0, Available=10
        dispatchOrderService.createDispatchOrder(f.org().getId(), new CreateDispatchOrderRequest(
                null, so1.id(), LocalDate.now(), "Addr", "DTDC", "KA01", "LR2", null, null,
                DispatchOrderStatus.POSTED,
                List.of(new DispatchOrderItemRequest(so1ItemId, f.fgItem().id(), new BigDecimal("15.000")))
        ));
        Assertions.assertEquals(0, BigDecimal.ZERO.compareTo(stockAvailabilityService.getReserved(f.org().getId(), f.fgItem().id(), f.wh().id())));
        Assertions.assertEquals(0, new BigDecimal("10.000").compareTo(stockAvailabilityService.getAvailable(f.org().getId(), f.fgItem().id(), f.wh().id())));
        Assertions.assertTrue(stockReservationService.getActiveReservations(f.org().getId(), StockReservationRefType.SALES_ORDER, so1.id()).isEmpty());

        // Confirm another SO for 6 and cancel it -> Reserved returns to 0
        SalesOrderResponse so3 = salesOrderService.createSalesOrder(f.org().getId(), new CreateSalesOrderRequest(
                null, f.customer().id(), f.wh().id(), LocalDate.now(), LocalDate.now().plusDays(5),
                null, null, null, null, SalesOrderStatus.DRAFT,
                List.of(new SalesOrderItemRequest(null, f.fgItem().id(), new BigDecimal("6.000"), new BigDecimal("1000.00")))
        ));
        so3 = salesOrderService.confirmSalesOrder(f.org().getId(), so3.id());
        Assertions.assertEquals(0, new BigDecimal("6.000").compareTo(stockAvailabilityService.getReserved(f.org().getId(), f.fgItem().id(), f.wh().id())));
        Assertions.assertEquals(0, new BigDecimal("4.000").compareTo(stockAvailabilityService.getAvailable(f.org().getId(), f.fgItem().id(), f.wh().id())));

        salesOrderService.cancelSalesOrder(f.org().getId(), so3.id());
        Assertions.assertEquals(0, BigDecimal.ZERO.compareTo(stockAvailabilityService.getReserved(f.org().getId(), f.fgItem().id(), f.wh().id())));
        Assertions.assertEquals(0, new BigDecimal("10.000").compareTo(stockAvailabilityService.getAvailable(f.org().getId(), f.fgItem().id(), f.wh().id())));
    }

    @Test
    @Transactional
    void productionOrderReleaseReservesMaterialsAndIssueOrCancelReconciles() {
        Fixture f = createFixture(false);
        openingStockService.createOpeningStock(f.org().getId(), CreateOpeningStockRequest.builder()
                .warehouseId(f.wh().id())
                .openingDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(new OpeningStockItemRequest(
                        f.rawItem().id(), new BigDecimal("30.000"), null, null, new BigDecimal("200.00"))))
                .build());

        bomService.createBom(f.org().getId(), CreateBomRequest.builder()
                .bomCode("BOM-RES-1")
                .productId(f.fgItem().id())
                .outputQuantity(BigDecimal.ONE)
                .items(List.of(BomItemRequest.builder().materialId(f.rawItem().id()).quantity(new BigDecimal("2.0000")).build()))
                .saveAndActivate(true)
                .build());

        ProductionOrderResponse mo = productionOrderService.createProductionOrder(f.org().getId(), CreateProductionOrderRequest.builder()
                .orderDate(LocalDate.now())
                .productId(f.fgItem().id())
                .productionQuantity(new BigDecimal("10.0000")) // needs 20 kg raw
                .sourceWarehouseId(f.wh().id())
                .finishedGoodsWarehouseId(f.wh().id())
                .releaseImmediately(true)
                .build());

        Assertions.assertEquals(0, new BigDecimal("20.000").compareTo(stockAvailabilityService.getReserved(f.org().getId(), f.rawItem().id(), f.wh().id())));
        Assertions.assertEquals(0, new BigDecimal("10.000").compareTo(stockAvailabilityService.getAvailable(f.org().getId(), f.rawItem().id(), f.wh().id())));

        // Issuing 12 kg drops Reserved by 12 -> 8 remaining reserved, OnHand = 18, Available = 10
        materialIssueService.createMaterialIssue(f.org().getId(), CreateMaterialIssueRequest.builder()
                .productionOrderId(mo.getId())
                .issueDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(MaterialIssueItemRequest.builder()
                        .materialId(f.rawItem().id())
                        .issueQuantity(new BigDecimal("12.000"))
                        .build()))
                .build());
        Assertions.assertEquals(0, new BigDecimal("18.000").compareTo(stockAvailabilityService.getOnHand(f.org().getId(), f.rawItem().id(), f.wh().id())));
        Assertions.assertEquals(0, new BigDecimal("8.000").compareTo(stockAvailabilityService.getReserved(f.org().getId(), f.rawItem().id(), f.wh().id())));
        Assertions.assertEquals(0, new BigDecimal("10.000").compareTo(stockAvailabilityService.getAvailable(f.org().getId(), f.rawItem().id(), f.wh().id())));

        // Cancel a second released draft MO and verify its reservation releases
        ProductionOrderResponse mo2 = productionOrderService.createProductionOrder(f.org().getId(), CreateProductionOrderRequest.builder()
                .orderDate(LocalDate.now())
                .productId(f.fgItem().id())
                .productionQuantity(new BigDecimal("3.0000")) // needs 6 kg raw
                .sourceWarehouseId(f.wh().id())
                .finishedGoodsWarehouseId(f.wh().id())
                .releaseImmediately(true)
                .build());
        Assertions.assertEquals(0, new BigDecimal("14.000").compareTo(stockAvailabilityService.getReserved(f.org().getId(), f.rawItem().id(), f.wh().id())));
        productionOrderService.cancelProductionOrder(f.org().getId(), mo2.getId());
        Assertions.assertEquals(0, new BigDecimal("8.000").compareTo(stockAvailabilityService.getReserved(f.org().getId(), f.rawItem().id(), f.wh().id())));
    }

    @Test
    @Transactional
    void lowStockAlertsEvaluateAvailablePlusOnOrderAgainstReorderLevel() {
        Fixture f = createFixture(false);
        openingStockService.createOpeningStock(f.org().getId(), CreateOpeningStockRequest.builder()
                .warehouseId(f.wh().id())
                .openingDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(new OpeningStockItemRequest(
                        f.fgItem().id(), new BigDecimal("10.000"), null, null, new BigDecimal("500.00"))))
                .build());

        // Reorder level is 25, Safety stock 10, Max stock 100.
        // Available = 10, Open PO = 5 -> Projected = 15 < 25 -> Suggested PO = 100 - 15 = 85
        PurchaseOrderResponse po1 = purchaseOrderService.createPurchaseOrder(f.org().getId(), new CreatePurchaseOrderRequest(
                null, f.supplier().id(), f.wh().id(), LocalDate.now(), null, "Replenish", PurchaseOrderStatus.DRAFT,
                List.of(new PurchaseOrderItemRequest(f.fgItem().id(), new BigDecimal("5.000"), new BigDecimal("400.00")))
        ));
        purchaseOrderService.updateStatus(f.org().getId(), po1.id(), PurchaseOrderStatus.ISSUED);

        List<LowStockAlertResponse> alerts = stockReservationService.getLowStockAlerts(f.org().getId());
        Assertions.assertEquals(1, alerts.size());
        LowStockAlertResponse alert = alerts.get(0);
        Assertions.assertEquals(f.fgItem().id(), alert.itemId());
        Assertions.assertEquals("CRITICAL", alert.severity()); // available 10 <= safetyStock 10
        Assertions.assertEquals(0, new BigDecimal("5.000").compareTo(alert.onOrderQuantity()));
        Assertions.assertEquals(0, new BigDecimal("15.000").compareTo(alert.netProjectedQuantity()));
        Assertions.assertEquals(0, new BigDecimal("85.000").compareTo(alert.suggestedOrderQuantity()));

        // Another PO for 15 brings netProjected = 10 + 20 = 30 >= 25 -> alert clears
        purchaseOrderService.createPurchaseOrder(f.org().getId(), new CreatePurchaseOrderRequest(
                null, f.supplier().id(), f.wh().id(), LocalDate.now(), null, "Replenish 2", PurchaseOrderStatus.DRAFT,
                List.of(new PurchaseOrderItemRequest(f.fgItem().id(), new BigDecimal("15.000"), new BigDecimal("400.00")))
        ));
        Assertions.assertTrue(stockReservationService.getLowStockAlerts(f.org().getId()).isEmpty());
    }

    @Test
    void concurrentOrderConfirmationsNeverOversellAvailableStock() throws Exception {
        Fixture f = createFixture(true);
        openingStockService.createOpeningStock(f.org().getId(), CreateOpeningStockRequest.builder()
                .warehouseId(f.wh().id())
                .openingDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(new OpeningStockItemRequest(
                        f.fgItem().id(), new BigDecimal("50.000"), null, null, new BigDecimal("500.00"))))
                .build());

        SalesOrderResponse soA = salesOrderService.createSalesOrder(f.org().getId(), new CreateSalesOrderRequest(
                null, f.customer().id(), f.wh().id(), LocalDate.now(), LocalDate.now().plusDays(3),
                null, null, null, null, SalesOrderStatus.DRAFT,
                List.of(new SalesOrderItemRequest(null, f.fgItem().id(), new BigDecimal("40.000"), new BigDecimal("1000.00")))
        ));
        SalesOrderResponse soB = salesOrderService.createSalesOrder(f.org().getId(), new CreateSalesOrderRequest(
                null, f.customer().id(), f.wh().id(), LocalDate.now(), LocalDate.now().plusDays(3),
                null, null, null, null, SalesOrderStatus.DRAFT,
                List.of(new SalesOrderItemRequest(null, f.fgItem().id(), new BigDecimal("20.000"), new BigDecimal("1000.00")))
        ));

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);

        Callable<Boolean> taskA = () -> {
            ready.countDown();
            go.await();
            try {
                salesOrderService.confirmSalesOrder(f.org().getId(), soA.id());
                return true;
            } catch (IllegalStateException ex) {
                return false;
            }
        };
        Callable<Boolean> taskB = () -> {
            ready.countDown();
            go.await();
            try {
                salesOrderService.confirmSalesOrder(f.org().getId(), soB.id());
                return true;
            } catch (IllegalStateException ex) {
                return false;
            }
        };

        Future<Boolean> futA = pool.submit(taskA);
        Future<Boolean> futB = pool.submit(taskB);
        ready.await(5, TimeUnit.SECONDS);
        go.countDown();

        boolean aOk = futA.get(15, TimeUnit.SECONDS);
        boolean bOk = futB.get(15, TimeUnit.SECONDS);
        pool.shutdownNow();

        // Exactly ONE of the two concurrent orders (40 or 20) may succeed against 50 on hand when sum = 60
        Assertions.assertTrue(aOk ^ bOk, "Exactly one order should confirm without overselling (a=" + aOk + ", b=" + bOk + ")");

        BigDecimal totalReserved = stockAvailabilityService.getReserved(f.org().getId(), f.fgItem().id(), f.wh().id());
        Assertions.assertTrue(totalReserved.compareTo(new BigDecimal("50.000")) <= 0,
                "Total reserved must never exceed OnHand (50), was: " + totalReserved);
    }
}
