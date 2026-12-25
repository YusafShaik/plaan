package com.mandren;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CompleteMaintenanceWorkOrderRequest;
import com.mandren.dto.request.CreateEquipmentRequest;
import com.mandren.dto.request.CreateMaintenancePlanRequest;
import com.mandren.dto.request.CreateMaintenanceWorkOrderRequest;
import com.mandren.dto.request.CreateItemRequest;
import com.mandren.dto.request.CreateOpeningStockRequest;
import com.mandren.dto.request.CreateWarehouseRequest;
import com.mandren.dto.request.CreateSupplierRequest;
import com.mandren.dto.request.CreatePurchaseOrderRequest;
import com.mandren.dto.request.PurchaseOrderItemRequest;
import com.mandren.dto.request.CreateGoodsReceiptRequest;
import com.mandren.dto.request.GoodsReceiptItemRequest;
import com.mandren.dto.request.IssueMaintenanceSpareRequest;
import com.mandren.dto.request.OpeningStockItemRequest;
import com.mandren.dto.request.StartMaintenanceWorkOrderRequest;
import com.mandren.dto.response.EquipmentMaintenanceHistoryItemResponse;
import com.mandren.dto.response.EquipmentResponse;
import com.mandren.dto.response.MaintenancePlanResponse;
import com.mandren.dto.response.MaintenanceWorkOrderResponse;
import com.mandren.dto.response.MaintenanceWorkOrderSummaryResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.MaintenancePlanRepository;
import com.mandren.repository.StockMovementRepository;
import com.mandren.service.EquipmentService;
import com.mandren.service.ItemService;
import com.mandren.service.GoodsReceiptService;
import com.mandren.service.MaintenanceSpareService;
import com.mandren.service.MaintenancePlanService;
import com.mandren.service.MaintenanceWorkOrderService;
import com.mandren.service.OpeningStockService;
import com.mandren.service.PurchaseOrderService;
import com.mandren.service.StockAvailabilityService;
import com.mandren.service.SupplierService;
import com.mandren.service.WarehouseService;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

@SpringBootTest
@Transactional
public class MaintenanceWorkOrderTests {

    @Autowired private MaintenanceWorkOrderService workOrderService;
    @Autowired private MaintenancePlanService maintenancePlanService;
    @Autowired private EquipmentService equipmentService;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private MaintenancePlanRepository plans;
    @Autowired private MaintenanceSpareService spares;
    @Autowired private ItemService itemService;
    @Autowired private WarehouseService warehouseService;
    @Autowired private OpeningStockService openingStock;
    @Autowired private PurchaseOrderService purchaseOrders;
    @Autowired private GoodsReceiptService receipts;
    @Autowired private SupplierService suppliers;
    @Autowired private StockAvailabilityService stockAvailability;
    @Autowired private StockMovementRepository stockMovements;

    private Organization org1;
    private Organization org2;
    private EquipmentResponse cuttingMachine;
    private EquipmentResponse drillingMachine;
    private MaintenancePlanResponse lubricationPlan;

    @BeforeEach
    public void setup() {
        String uid = UUID.randomUUID().toString().substring(0, 8);
        org1 = organizationRepository.save(Organization.builder()
                .name("MWO Org " + uid).slug("mwo-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());
        org2 = organizationRepository.save(Organization.builder()
                .name("MWO Other " + uid).slug("mwo-o-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());

        cuttingMachine = equipmentService.create(org1.getId(), new CreateEquipmentRequest(
                "EQ-001", "Wood Cutting Machine", null, null, null, "Cutting Area",
                null, null, EquipmentOperationalStatus.OPERATIONAL, EquipmentRecordStatus.ACTIVE));
        drillingMachine = equipmentService.create(org1.getId(), new CreateEquipmentRequest(
                "EQ-002", "Drilling Machine", null, null, null, "Assembly Area",
                null, null, EquipmentOperationalStatus.OPERATIONAL, EquipmentRecordStatus.ACTIVE));

        lubricationPlan = maintenancePlanService.create(org1.getId(), new CreateMaintenancePlanRequest(
                null, "Lubrication", cuttingMachine.id(), 30, LocalDate.of(2026, 12, 1),
                "1. Clean\n2. Lubricate", null, MaintenancePlanStatus.ACTIVE));
    }

    @Test
    void scheduledPreventiveWorkOrderUsesTheTenantDateAndOnlyRunsOncePerCycle() {
        var firstRun = Instant.parse("2026-11-23T12:00:00Z");
        var localNextDay = Instant.parse("2026-11-23T20:00:00Z");
        workOrderService.schedulePreventiveWorkOrder(lubricationPlan.id(), firstRun, 7);
        Assertions.assertEquals(0, workOrderService.getSummary(org1.getId()).openCount());
        Assertions.assertTrue(plans.findScheduleCandidates(LocalDate.of(2026, 12, 1)).contains(lubricationPlan.id()));

        workOrderService.schedulePreventiveWorkOrder(lubricationPlan.id(), localNextDay, 7);
        workOrderService.schedulePreventiveWorkOrder(lubricationPlan.id(), localNextDay.plusSeconds(1), 7);
        var scheduled = workOrderService.getWorkOrders(org1.getId(), null, null, null, null, PageRequest.of(0, 10));
        Assertions.assertEquals(1, scheduled.totalElements());
        var order = scheduled.content().getFirst();
        Assertions.assertEquals(lubricationPlan.nextDueDate(), order.scheduledDueDate());
        Assertions.assertEquals(lubricationPlan.nextDueDate(), order.workOrderDate());
        Assertions.assertFalse(plans.findScheduleCandidates(LocalDate.of(2026, 12, 1)).contains(lubricationPlan.id()));

        workOrderService.cancel(org1.getId(), order.id());
        workOrderService.schedulePreventiveWorkOrder(lubricationPlan.id(), localNextDay, 7);
        Assertions.assertEquals(0, workOrderService.getSummary(org1.getId()).openCount());
    }

    @Test
    void issuesSparesAtFifoCostAndReusesTheSameIssueOnRetry() {
        Long orgId = org1.getId();
        org1.setValuationMethod(ValuationMethod.FIFO);
        var item = itemService.createItem(orgId, new CreateItemRequest(
                "BEARING", "Bearing", null, "Raw Material", null, null, "Nos", null, true));
        var warehouse = warehouseService.createWarehouse(orgId, new CreateWarehouseRequest(
                "STORE", "Spares store", null, null, true));
        LocalDate today = LocalDate.now();
        BigDecimal batchQuantity = BigDecimal.valueOf(2);
        openingStock.createOpeningStock(orgId, CreateOpeningStockRequest.builder()
                .warehouseId(warehouse.id()).openingDate(today.minusDays(1)).postImmediately(true)
                .items(List.of(OpeningStockItemRequest.builder().itemId(item.id())
                        .quantity(batchQuantity).unitCost(new BigDecimal("100")).build()))
                .build());
        var supplier = suppliers.createSupplier(orgId,
                new CreateSupplierRequest(null, "Bearing supplier", null, null, null, null, null, true));
        var purchase = purchaseOrders.createPurchaseOrder(orgId, new CreatePurchaseOrderRequest(
                null, supplier.id(), warehouse.id(), today, null, null, PurchaseOrderStatus.DRAFT,
                List.of(new PurchaseOrderItemRequest(item.id(), batchQuantity, new BigDecimal("150")))));
        purchaseOrders.updateStatus(orgId, purchase.id(), PurchaseOrderStatus.ISSUED);
        var receipt = receipts.createGoodsReceipt(orgId, new CreateGoodsReceiptRequest(null, purchase.id(),
                today, null, null, GoodsReceiptStatus.DRAFT,
                List.of(new GoodsReceiptItemRequest(purchase.items().getFirst().id(), item.id(), batchQuantity))));
        receipts.postGoodsReceipt(orgId, receipt.id());
        var order = workOrderService.create(orgId, new CreateMaintenanceWorkOrderRequest(
                null, today, MaintenanceWorkOrderType.PREVENTIVE, cuttingMachine.id(), lubricationPlan.id(),
                null, null, null, null, null, null));
        workOrderService.start(orgId, order.id(), null);
        var request = new IssueMaintenanceSpareRequest(UUID.randomUUID(), item.id(), warehouse.id(),
                null, new BigDecimal("3.000"), null, null);
        var issued = spares.issue(orgId, order.id(), request);
        Assertions.assertEquals(issued.id(), spares.issue(orgId, order.id(), request).id());
        Assertions.assertEquals(new BigDecimal("350.00"), issued.totalCost());
        Assertions.assertEquals(new BigDecimal("116.6667"), issued.unitCost());
        Assertions.assertEquals(0, BigDecimal.ONE.compareTo(stockAvailability.getAvailable(orgId, item.id(), warehouse.id())));
        Assertions.assertEquals(new BigDecimal("350.00"), workOrderService.getById(orgId, order.id()).sparesCost());
        Assertions.assertEquals(new BigDecimal("350.00"), workOrderService.getById(orgId, order.id()).totalMaintenanceCost());
        Assertions.assertEquals(1, spares.list(orgId, order.id()).size());
        Assertions.assertTrue(stockMovements.findStockLedgerMovements(orgId, item.id(), warehouse.id()).stream()
                .anyMatch(movement -> movement.getId().equals(issued.stockMovementId())));
        Assertions.assertThrows(ResourceNotFoundException.class, () -> spares.list(org2.getId(), order.id()));
    }

    @Test
    public void testPreventiveLifecycleAndPlanReschedule() {
        MaintenanceWorkOrderResponse created = workOrderService.create(org1.getId(),
                new CreateMaintenanceWorkOrderRequest(
                        null, LocalDate.of(2026, 11, 26), MaintenanceWorkOrderType.PREVENTIVE,
                        cuttingMachine.id(), lubricationPlan.id(), MaintenanceWorkOrderPriority.MEDIUM,
                        "Ravi", null, null, null, null));
        Assertions.assertTrue(created.workOrderNumber().startsWith("MWO-"));
        Assertions.assertEquals(MaintenanceWorkOrderStatus.OPEN, created.status());
        Assertions.assertEquals("Lubrication", created.activityName());
        Assertions.assertNotNull(created.instructions());

        // Duplicate open/in-progress against same plan blocked
        Assertions.assertThrows(IllegalStateException.class, () ->
                workOrderService.create(org1.getId(), new CreateMaintenanceWorkOrderRequest(
                        null, LocalDate.now(), MaintenanceWorkOrderType.PREVENTIVE,
                        cuttingMachine.id(), lubricationPlan.id(), null, null, null, null, null, null)));

        MaintenanceWorkOrderResponse started = workOrderService.start(org1.getId(), created.id(),
                new StartMaintenanceWorkOrderRequest(LocalDate.of(2026, 12, 3), LocalTime.of(10, 0)));
        Assertions.assertEquals(MaintenanceWorkOrderStatus.IN_PROGRESS, started.status());
        Assertions.assertEquals(EquipmentOperationalStatus.UNDER_MAINTENANCE,
                equipmentService.getById(org1.getId(), cuttingMachine.id()).operationalStatus());

        MaintenanceWorkOrderResponse completed = workOrderService.complete(org1.getId(), created.id(),
                new CompleteMaintenanceWorkOrderRequest(
                        "Lubricated moving parts",
                        LocalDate.of(2026, 12, 3),
                        LocalTime.of(11, 0),
                        true,
                        null));
        Assertions.assertEquals(MaintenanceWorkOrderStatus.COMPLETED, completed.status());
        Assertions.assertEquals(60, completed.durationMinutes());
        Assertions.assertEquals(EquipmentOperationalStatus.OPERATIONAL,
                equipmentService.getById(org1.getId(), cuttingMachine.id()).operationalStatus());

        MaintenancePlanResponse plan = maintenancePlanService.getById(org1.getId(), lubricationPlan.id());
        Assertions.assertEquals(LocalDate.of(2026, 12, 3), plan.lastCompletedDate());
        Assertions.assertEquals(LocalDate.of(2027, 1, 2), plan.nextDueDate());

        List<EquipmentMaintenanceHistoryItemResponse> history =
                workOrderService.getHistoryByEquipment(org1.getId(), cuttingMachine.id());
        Assertions.assertEquals(1, history.size());
        Assertions.assertEquals(completed.id(), history.get(0).workOrderId());
        Assertions.assertEquals(MaintenanceWorkOrderType.PREVENTIVE, history.get(0).type());
    }

    @Test
    public void testBreakdownDowntimeAndCancel() {
        MaintenanceWorkOrderResponse created = workOrderService.create(org1.getId(),
                new CreateMaintenanceWorkOrderRequest(
                        null, LocalDate.of(2026, 11, 26), MaintenanceWorkOrderType.BREAKDOWN,
                        drillingMachine.id(), null, MaintenanceWorkOrderPriority.HIGH,
                        "Asha", "Motor stopped working during production.", "urgent",
                        LocalDate.of(2026, 11, 26), LocalTime.of(10, 0)));
        Assertions.assertEquals(MaintenanceWorkOrderStatus.OPEN, created.status());
        Assertions.assertEquals(EquipmentOperationalStatus.BREAKDOWN,
                equipmentService.getById(org1.getId(), drillingMachine.id()).operationalStatus());

        workOrderService.start(org1.getId(), created.id(),
                new StartMaintenanceWorkOrderRequest(LocalDate.of(2026, 11, 26), LocalTime.of(10, 30)));

        MaintenanceWorkOrderResponse completed = workOrderService.complete(org1.getId(), created.id(),
                new CompleteMaintenanceWorkOrderRequest(
                        "Replaced faulty motor and tested machine operation.",
                        LocalDate.of(2026, 11, 26),
                        LocalTime.of(14, 0),
                        true,
                        null));
        Assertions.assertEquals(240, completed.downtimeMinutes()); // 10:00 → 14:00
        Assertions.assertEquals(210, completed.durationMinutes()); // 10:30 → 14:00
        Assertions.assertEquals(EquipmentOperationalStatus.OPERATIONAL,
                equipmentService.getById(org1.getId(), drillingMachine.id()).operationalStatus());

        // Cancel path: open breakdown then cancel restores operational
        MaintenanceWorkOrderResponse openBd = workOrderService.create(org1.getId(),
                new CreateMaintenanceWorkOrderRequest(
                        null, LocalDate.now(), MaintenanceWorkOrderType.BREAKDOWN,
                        drillingMachine.id(), null, null, null, "Belt snapped", null,
                        LocalDate.now(), LocalTime.of(9, 0)));
        Assertions.assertEquals(EquipmentOperationalStatus.BREAKDOWN,
                equipmentService.getById(org1.getId(), drillingMachine.id()).operationalStatus());
        workOrderService.cancel(org1.getId(), openBd.id());
        Assertions.assertEquals(EquipmentOperationalStatus.OPERATIONAL,
                equipmentService.getById(org1.getId(), drillingMachine.id()).operationalStatus());
    }

    @Test
    public void testUnsuccessfulPreventiveDoesNotAdvancePlan() {
        MaintenanceWorkOrderResponse created = workOrderService.create(org1.getId(),
                new CreateMaintenanceWorkOrderRequest(
                        null, LocalDate.now(), MaintenanceWorkOrderType.PREVENTIVE,
                        cuttingMachine.id(), lubricationPlan.id(), null, null, null, null, null, null));
        workOrderService.start(org1.getId(), created.id(), null);
        workOrderService.complete(org1.getId(), created.id(),
                new CompleteMaintenanceWorkOrderRequest(
                        "Could not finish — parts unavailable",
                        LocalDate.now(), LocalTime.now(), false, "Need spare parts"));

        MaintenancePlanResponse plan = maintenancePlanService.getById(org1.getId(), lubricationPlan.id());
        Assertions.assertEquals(LocalDate.of(2026, 12, 1), plan.nextDueDate());
        Assertions.assertNull(plan.lastCompletedDate());
        Assertions.assertEquals(EquipmentOperationalStatus.BREAKDOWN,
                equipmentService.getById(org1.getId(), cuttingMachine.id()).operationalStatus());
    }

    @Test
    public void testOneInProgressPerEquipmentAndDeactivateBlocked() {
        MaintenanceWorkOrderResponse first = workOrderService.create(org1.getId(),
                new CreateMaintenanceWorkOrderRequest(
                        null, LocalDate.now(), MaintenanceWorkOrderType.PREVENTIVE,
                        cuttingMachine.id(), lubricationPlan.id(), null, null, null, null, null, null));
        workOrderService.start(org1.getId(), first.id(), null);

        MaintenanceWorkOrderResponse breakdown = workOrderService.create(org1.getId(),
                new CreateMaintenanceWorkOrderRequest(
                        null, LocalDate.now(), MaintenanceWorkOrderType.BREAKDOWN,
                        cuttingMachine.id(), null, null, null, "Unexpected noise", null,
                        LocalDate.now(), LocalTime.NOON));
        Assertions.assertThrows(IllegalStateException.class, () ->
                workOrderService.start(org1.getId(), breakdown.id(), null));

        Assertions.assertThrows(IllegalStateException.class, () ->
                equipmentService.deactivate(org1.getId(), cuttingMachine.id()));
    }

    @Test
    public void testTenantIsolationAndSummary() {
        workOrderService.create(org1.getId(), new CreateMaintenanceWorkOrderRequest(
                null, LocalDate.now(), MaintenanceWorkOrderType.BREAKDOWN,
                drillingMachine.id(), null, null, null, "Sensor fault", null,
                LocalDate.now(), LocalTime.of(8, 0)));

        MaintenanceWorkOrderSummaryResponse summary = workOrderService.getSummary(org1.getId());
        Assertions.assertEquals(1, summary.openCount());

        Assertions.assertEquals(0, workOrderService.getSummary(org2.getId()).openCount());
        Assertions.assertThrows(ResourceNotFoundException.class, () ->
                workOrderService.getById(org2.getId(),
                        workOrderService.getWorkOrders(org1.getId(), null, null, null, null,
                                PageRequest.of(0, 10)).content().get(0).id()));
    }
}
