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
import java.util.Set;
import java.util.UUID;

@SpringBootTest
@Transactional
class WorkCenterOperationsAndCapacityTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository orgConfigRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private ItemService itemService;
    @Autowired private BomService bomService;
    @Autowired private EquipmentService equipmentService;
    @Autowired private WorkCenterService workCenterService;
    @Autowired private RoutingService routingService;
    @Autowired private ProductionOrderService productionOrderService;

    private record Fixture(
            Organization org,
            WarehouseResponse wh,
            ItemResponse fg,
            WorkCenterResponse wc,
            EquipmentResponse eq
    ) {}

    private Fixture createFixture(boolean enforceRoutingSeq, BigDecimal hourlyRate, BigDecimal overheadRate) {
        String s = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("WC Org " + s)
                .slug("wc-org-" + s)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());
        orgConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(Set.of("MANUFACTURING", "INVENTORY", "MASTER_DATA", "MAINTENANCE"))
                .flowPolicies(OrganizationConfig.FlowPolicies.builder()
                        .incomingQcRequired(false)
                        .finishedGoodsQcRequired(false)
                        .build())
                .build());

        WarehouseResponse wh = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-" + s, "Main Shop", "BLR", "Plant", true));
        ItemResponse fg = itemService.createItem(org.getId(), new CreateItemRequest(
                "FG-" + s, "CNC Spindle", null, "Finished Goods", null, null, "Nos", "Part", true));
        ItemResponse raw = itemService.createItem(org.getId(), new CreateItemRequest(
                "RAW-" + s, "Steel Rod", null, "Raw Material", null, null, "kg", "Rod", true));

        bomService.createBom(org.getId(), CreateBomRequest.builder()
                .bomCode("BOM-" + s)
                .productId(fg.id())
                .outputQuantity(BigDecimal.ONE)
                .items(List.of(new BomItemRequest(raw.id(), BigDecimal.ONE)))
                .saveAndActivate(true)
                .build());

        EquipmentResponse eq = equipmentService.create(org.getId(), new CreateEquipmentRequest(
                "EQ-" + s, "5-Axis Mill", "Haas", "VF-2", null, "Bay A", null, null, null, null));

        WorkCenterResponse wc = workCenterService.create(org.getId(), new CreateWorkCenterRequest(
                "WC-" + s, "CNC Mill Cell", "Machining cell",
                hourlyRate, overheadRate, 2, new BigDecimal("8.00"), new BigDecimal("90.00"), eq.id()));

        List<RoutingOperationRequest> ops = enforceRoutingSeq
                ? List.of(
                        new RoutingOperationRequest(1, "Cut Stock", wc.id(), new BigDecimal("10.00"), null),
                        new RoutingOperationRequest(2, "Rough Turn", wc.id(), new BigDecimal("20.00"), null),
                        new RoutingOperationRequest(3, "Finish Grind", wc.id(), new BigDecimal("30.00"), null))
                : List.of(
                        new RoutingOperationRequest(1, "Finish Mill", wc.id(), new BigDecimal("30.00"), null));

        routingService.create(org.getId(), new CreateRoutingRequest(
                null, fg.id(), "Standard route", true, enforceRoutingSeq, ops));

        return new Fixture(org, wh, fg, wc, eq);
    }

    @Test
    void sequenceGatingBlocksOutOfOrderStartAndComplete() {
        Fixture f = createFixture(true, new BigDecimal("500.00"), new BigDecimal("200.00"));
        ProductionOrderResponse mo = productionOrderService.createProductionOrder(f.org().getId(),
                CreateProductionOrderRequest.builder()
                        .orderDate(LocalDate.now())
                        .productId(f.fg().id())
                        .productionQuantity(BigDecimal.ONE)
                        .sourceWarehouseId(f.wh().id())
                        .finishedGoodsWarehouseId(f.wh().id())
                        .releaseImmediately(true)
                        .build());

        List<ProductionOrderOperationResponse> ops = mo.getOperations();
        Assertions.assertEquals(3, ops.size());
        Assertions.assertTrue(ops.get(0).enforceSequence());

        Long step1Id = ops.get(0).id();
        Long step2Id = ops.get(1).id();
        Long step3Id = ops.get(2).id();

        // Out-of-order start and complete on step 3 must throw IllegalStateException (400 Bad Request)
        IllegalStateException startErr = Assertions.assertThrows(IllegalStateException.class,
                () -> productionOrderService.startOperation(f.org().getId(), mo.getId(), step3Id, null, "op1"));
        Assertions.assertTrue(startErr.getMessage().contains("before prior operation #1"));

        IllegalStateException completeErr = Assertions.assertThrows(IllegalStateException.class,
                () -> productionOrderService.completeOperation(f.org().getId(), mo.getId(), step3Id, null, "op1"));
        Assertions.assertTrue(completeErr.getMessage().contains("before prior operation #1"));

        // Completing step 1 unlocks step 2; step 3 remains blocked until step 2 is completed
        productionOrderService.startOperation(f.org().getId(), mo.getId(), step1Id, null, "op1");
        productionOrderService.completeOperation(f.org().getId(), mo.getId(), step1Id, null, "op1");

        Assertions.assertThrows(IllegalStateException.class,
                () -> productionOrderService.startOperation(f.org().getId(), mo.getId(), step3Id, null, "op1"));

        productionOrderService.completeOperation(f.org().getId(), mo.getId(), step2Id, null, "op1");
        ProductionOrderResponse finalMo = productionOrderService.completeOperation(
                f.org().getId(), mo.getId(), step3Id, null, "op1");
        Assertions.assertEquals(ProductionOrderOperationStatus.COMPLETED, finalMo.getOperations().get(2).status());
    }

    @Test
    void startPauseCompleteFlowsActualAndSetupMinutesIntoCostingAndLoadReport() {
        Fixture f = createFixture(false, new BigDecimal("600.00"), new BigDecimal("300.00"));
        Assertions.assertEquals(0, new BigDecimal("14.40").compareTo(f.wc().dailyCapacityHours()));
        Assertions.assertEquals(f.eq().equipmentCode(), f.wc().equipmentCode());

        // MO qty = 4 -> plannedMinutes = 30 * 4 = 120 min (2 hrs) -> plannedLabor = 1200.00
        ProductionOrderResponse mo = productionOrderService.createProductionOrder(f.org().getId(),
                CreateProductionOrderRequest.builder()
                        .orderDate(LocalDate.now())
                        .productId(f.fg().id())
                        .productionQuantity(new BigDecimal("4.0000"))
                        .sourceWarehouseId(f.wh().id())
                        .finishedGoodsWarehouseId(f.wh().id())
                        .releaseImmediately(true)
                        .build());
        Long opId = mo.getOperations().get(0).id();

        ProductionOrderResponse started = productionOrderService.startOperation(
                f.org().getId(), mo.getId(), opId, new StartOperationRequest(null, "Ramesh"), "mgr");
        Assertions.assertEquals(ProductionOrderOperationStatus.IN_PROGRESS, started.getOperations().get(0).status());

        ProductionOrderResponse paused = productionOrderService.pauseOperation(
                f.org().getId(), mo.getId(), opId, "mgr");
        Assertions.assertEquals(ProductionOrderOperationStatus.PAUSED, paused.getOperations().get(0).status());

        // Log 30 setup + 150 run = 180 min (3.00 hrs) + 2 scrap -> actualLabor = 1800.00, overhead = 900.00
        ProductionOrderResponse completed = productionOrderService.completeOperation(
                f.org().getId(), mo.getId(), opId,
                new CompleteOperationRequest(new BigDecimal("30.00"), new BigDecimal("150.00"), new BigDecimal("2.0000"), null, "Ramesh"),
                "mgr");

        Assertions.assertEquals(0, new BigDecimal("1200.00").compareTo(completed.getPlannedLaborCost()));
        Assertions.assertEquals(0, new BigDecimal("1800.00").compareTo(completed.getActualLaborCost()));
        Assertions.assertEquals(0, new BigDecimal("900.00").compareTo(completed.getOverheadCost()));
        Assertions.assertEquals(0, new BigDecimal("2.0000").compareTo(completed.getOperations().get(0).scrapQty()));
        Assertions.assertEquals("Ramesh", completed.getOperations().get(0).operatorName());

        // Verify 7-day Work Center Load & Efficiency Report
        List<WorkCenterLoadRowResponse> report = workCenterService.getLoadReport(f.org().getId(), 7);
        WorkCenterLoadRowResponse row = report.stream()
                .filter(r -> r.workCenterId().equals(f.wc().id()))
                .findFirst()
                .orElseThrow();
        Assertions.assertEquals(0, new BigDecimal("100.80").compareTo(row.periodCapacityHours()));
        Assertions.assertEquals(0, new BigDecimal("2.00").compareTo(row.plannedHours()));
        Assertions.assertEquals(0, new BigDecimal("3.00").compareTo(row.actualHours()));
        Assertions.assertEquals(0, new BigDecimal("1.98").compareTo(row.utilizationPercent()));
        Assertions.assertEquals(0, new BigDecimal("66.67").compareTo(row.measuredEfficiencyPercent()));
        Assertions.assertEquals(0, new BigDecimal("2.000").compareTo(row.totalScrapQty()));
        Assertions.assertEquals(1, row.completedOperationCount());
    }
}
