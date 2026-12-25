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
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@SpringBootTest
class MrpPlanningEngineTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository orgConfigRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private ItemService itemService;
    @Autowired private SupplierService supplierService;
    @Autowired private CustomerService customerService;
    @Autowired private OpeningStockService openingStockService;
    @Autowired private SalesOrderService salesOrderService;
    @Autowired private BomService bomService;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private MrpPlanningService mrpPlanningService;

    private record Fixture(
            Organization org,
            WarehouseResponse wh,
            ItemResponse fg,
            ItemResponse sub,
            ItemResponse rawA,
            ItemResponse rawB,
            CustomerResponse customer,
            SupplierResponse supplier
    ) {}

    private Fixture createFixture() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("MRP Org " + s)
                .slug("mrp-org-" + s)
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
                        .strictStockReservation(false)
                        .build())
                .build());

        WarehouseResponse wh = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-" + s, "MRP Warehouse", "BLR", "Plant", true));
        ItemResponse fg = itemService.createItem(org.getId(), new CreateItemRequest(
                "FG-" + s, "Control Panel", null, "Finished Goods", null, null, "Nos",
                null, null, null, null, null, "FG",
                null, BigDecimal.ZERO, null, 2, true, null));
        ItemResponse sub = itemService.createItem(org.getId(), new CreateItemRequest(
                "SUB-" + s, "Power Module", null, "Sub-Assembly", null, null, "Nos",
                null, null, null, null, null, "Sub",
                null, new BigDecimal("2.000"), null, 3, true, null));
        ItemResponse rawA = itemService.createItem(org.getId(), new CreateItemRequest(
                "RAW-A-" + s, "Copper Busbar", null, "Raw Material", null, null, "kg",
                null, null, null, null, null, "Raw A",
                null, new BigDecimal("10.000"), null, 5, true, null));
        ItemResponse rawB = itemService.createItem(org.getId(), new CreateItemRequest(
                "RAW-B-" + s, "DIN Rail", null, "Raw Material", null, null, "m",
                null, null, null, null, null, "Raw B",
                null, BigDecimal.ZERO, null, 4, true, null));

        CustomerResponse cust = customerService.createCustomer(org.getId(), new CreateCustomerRequest(
                null, "Factory Buyer " + s, null, null, null, null, null, null, true));
        SupplierResponse sup = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                null, "Metal Corp " + s, null, null, null, null, null, true));

        return new Fixture(org, wh, fg, sub, rawA, rawB, cust, sup);
    }

    @Test
    @Transactional
    void multiLevelBomYieldNettingAndLeadTimeBackScheduling() {
        Fixture f = createFixture();

        // Stock: sub = 4, rawA = 20
        openingStockService.createOpeningStock(f.org().getId(), CreateOpeningStockRequest.builder()
                .warehouseId(f.wh().id())
                .openingDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(
                        new OpeningStockItemRequest(f.sub().id(), new BigDecimal("4.000"), null, null, new BigDecimal("100.00")),
                        new OpeningStockItemRequest(f.rawA().id(), new BigDecimal("20.000"), null, null, new BigDecimal("50.00"))
                ))
                .build());

        // FG BOM: 1 FG -> 2 Sub + 1 RawB (leadTime FG=2d)
        bomService.createBom(f.org().getId(), CreateBomRequest.builder()
                .bomCode("BOM-FG-1")
                .productId(f.fg().id())
                .outputQuantity(BigDecimal.ONE)
                .items(List.of(
                        BomItemRequest.builder().materialId(f.sub().id()).quantity(new BigDecimal("2.0000")).build(),
                        BomItemRequest.builder().materialId(f.rawB().id()).quantity(new BigDecimal("1.0000")).build()
                ))
                .saveAndActivate(true)
                .build());

        // Sub BOM: 1 Sub (80% yield!) -> 5 RawA (leadTime Sub=3d)
        bomService.createBom(f.org().getId(), CreateBomRequest.builder()
                .bomCode("BOM-SUB-1")
                .productId(f.sub().id())
                .outputQuantity(BigDecimal.ONE)
                .expectedYieldPercent(new BigDecimal("80.00"))
                .items(List.of(
                        BomItemRequest.builder().materialId(f.rawA().id()).quantity(new BigDecimal("5.0000")).build()
                ))
                .saveAndActivate(true)
                .build());

        // Confirmed SO for 10 FG due today + 20 days
        LocalDate soDue = LocalDate.now().plusDays(20);
        SalesOrderResponse so = salesOrderService.createSalesOrder(f.org().getId(), new CreateSalesOrderRequest(
                null, f.customer().id(), f.wh().id(), LocalDate.now(), soDue,
                null, null, null, null, SalesOrderStatus.DRAFT,
                List.of(new SalesOrderItemRequest(null, f.fg().id(), new BigDecimal("10.000"), new BigDecimal("2000.00")))
        ));
        salesOrderService.confirmSalesOrder(f.org().getId(), so.id());

        MrpRunResponse run = mrpPlanningService.executeRun(f.org().getId(), 30, "mrp-tester");
        Assertions.assertEquals("MRP-001", run.runNumber());
        Assertions.assertEquals(2, run.productionSuggestionsCount());
        Assertions.assertEquals(2, run.purchaseSuggestionsCount());

        Map<Long, MrpSuggestionResponse> byItem = run.suggestions().stream()
                .collect(Collectors.toMap(MrpSuggestionResponse::itemId, Function.identity()));

        // FG: gross 10, net 10, reqBy = +20d, orderDate = +18d
        MrpSuggestionResponse fgSug = byItem.get(f.fg().id());
        Assertions.assertEquals(MrpSuggestionType.PRODUCTION_ORDER, fgSug.suggestionType());
        Assertions.assertEquals(0, new BigDecimal("10.000").compareTo(fgSug.netShortageQty()));
        Assertions.assertEquals(soDue, fgSug.requiredByDate());
        Assertions.assertEquals(soDue.minusDays(2), fgSug.suggestedOrderDate());

        // Sub: gross 20 + safety 2 - stock 4 = 18, reqBy = +18d, orderDate = +15d
        MrpSuggestionResponse subSug = byItem.get(f.sub().id());
        Assertions.assertEquals(MrpSuggestionType.PRODUCTION_ORDER, subSug.suggestionType());
        Assertions.assertEquals(0, new BigDecimal("18.000").compareTo(subSug.netShortageQty()));
        Assertions.assertEquals(soDue.minusDays(2), subSug.requiredByDate());
        Assertions.assertEquals(soDue.minusDays(5), subSug.suggestedOrderDate());

        // RawA: (18 / 0.80) * 5 = 112.500 + safety 10 - stock 20 = 102.500, reqBy = +15d, orderDate = +10d
        MrpSuggestionResponse rawASug = byItem.get(f.rawA().id());
        Assertions.assertEquals(MrpSuggestionType.PURCHASE_ORDER, rawASug.suggestionType());
        Assertions.assertEquals(0, new BigDecimal("112.500").compareTo(rawASug.grossReqQty()));
        Assertions.assertEquals(0, new BigDecimal("102.500").compareTo(rawASug.netShortageQty()));
        Assertions.assertEquals(soDue.minusDays(5), rawASug.requiredByDate());
        Assertions.assertEquals(soDue.minusDays(10), rawASug.suggestedOrderDate());

        // RawB: 10 * 1 = 10, reqBy = +18d, orderDate = +14d
        MrpSuggestionResponse rawBSug = byItem.get(f.rawB().id());
        Assertions.assertEquals(MrpSuggestionType.PURCHASE_ORDER, rawBSug.suggestionType());
        Assertions.assertEquals(0, new BigDecimal("10.000").compareTo(rawBSug.netShortageQty()));
        Assertions.assertEquals(soDue.minusDays(6), rawBSug.suggestedOrderDate());
    }

    @Test
    @Transactional
    void reservationsOpenSuppliesGroupedConversionAndDismiss() {
        Fixture f = createFixture();

        // Stock: fg = 20 (SO reserves 12 -> available 8, usable 20 -> covers gross 12 with 0 shortage!),
        // sub = 4, rawA = 20
        openingStockService.createOpeningStock(f.org().getId(), CreateOpeningStockRequest.builder()
                .warehouseId(f.wh().id())
                .openingDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(
                        new OpeningStockItemRequest(f.fg().id(), new BigDecimal("20.000"), null, null, new BigDecimal("500.00")),
                        new OpeningStockItemRequest(f.sub().id(), new BigDecimal("4.000"), null, null, new BigDecimal("100.00")),
                        new OpeningStockItemRequest(f.rawA().id(), new BigDecimal("20.000"), null, null, new BigDecimal("50.00"))
                ))
                .build());

        bomService.createBom(f.org().getId(), CreateBomRequest.builder()
                .bomCode("BOM-FG-2")
                .productId(f.fg().id())
                .outputQuantity(BigDecimal.ONE)
                .items(List.of(BomItemRequest.builder().materialId(f.sub().id()).quantity(new BigDecimal("2.0000")).build()))
                .saveAndActivate(true)
                .build());

        // Confirmed SO for 12 FG (reserves 12 FG out of 20 on-hand -> still 0 shortage on FG!)
        SalesOrderResponse coveredSo = salesOrderService.createSalesOrder(f.org().getId(), new CreateSalesOrderRequest(
                null, f.customer().id(), f.wh().id(), LocalDate.now(), LocalDate.now().plusDays(10),
                null, null, null, null, SalesOrderStatus.DRAFT,
                List.of(new SalesOrderItemRequest(null, f.fg().id(), new BigDecimal("12.000"), new BigDecimal("1000.00")))
        ));
        salesOrderService.confirmSalesOrder(f.org().getId(), coveredSo.id());

        // Second SO for another 10 FG (total FG demand = 22, usable = 20 -> net shortage = 2 FG)
        SalesOrderResponse secondSo = salesOrderService.createSalesOrder(f.org().getId(), new CreateSalesOrderRequest(
                null, f.customer().id(), f.wh().id(), LocalDate.now(), LocalDate.now().plusDays(12),
                null, null, null, null, SalesOrderStatus.DRAFT,
                List.of(new SalesOrderItemRequest(null, f.fg().id(), new BigDecimal("10.000"), new BigDecimal("1000.00")))
        ));
        salesOrderService.confirmSalesOrder(f.org().getId(), secondSo.id());

        // Open PO for 5 rawA -> netted off rawA safety stock 10 + 0 (no sub BOM here), so rawA net = max(0, 10 - 20 - 5) = 0;
        // Let's also make an active BOM on Sub requiring 10 rawA + 5 rawB so both rawA & rawB have shortages despite open PO on rawA.
        bomService.createBom(f.org().getId(), CreateBomRequest.builder()
                .bomCode("BOM-SUB-2")
                .productId(f.sub().id())
                .outputQuantity(BigDecimal.ONE)
                .items(List.of(
                        BomItemRequest.builder().materialId(f.rawA().id()).quantity(new BigDecimal("10.0000")).build(),
                        BomItemRequest.builder().materialId(f.rawB().id()).quantity(new BigDecimal("5.0000")).build()
                ))
                .saveAndActivate(true)
                .build());

        PurchaseOrderResponse openPo = purchaseOrderService.createPurchaseOrder(f.org().getId(), new CreatePurchaseOrderRequest(
                null, f.supplier().id(), f.wh().id(), LocalDate.now(), LocalDate.now().plusDays(3), "Open supply", PurchaseOrderStatus.ISSUED,
                List.of(new PurchaseOrderItemRequest(f.rawA().id(), new BigDecimal("5.000"), new BigDecimal("50.00")))
        ));
        Assertions.assertNotNull(openPo.id());

        MrpRunResponse run = mrpPlanningService.executeRun(f.org().getId(), 30, "mrp-tester");
        Map<Long, MrpSuggestionResponse> byItem = run.suggestions().stream()
                .collect(Collectors.toMap(MrpSuggestionResponse::itemId, Function.identity()));

        // FG: gross 22, usable 20 (incl. 12 reserved for coveredSo!) -> net = 2 (no double subtraction!)
        MrpSuggestionResponse fgSug = byItem.get(f.fg().id());
        Assertions.assertEquals(0, new BigDecimal("2.000").compareTo(fgSug.netShortageQty()));
        Assertions.assertEquals(0, new BigDecimal("20.000").compareTo(fgSug.onHandQty()));

        // Sub: gross 4 (2 FG * 2), safety 2, usable 4 -> net = 2
        MrpSuggestionResponse subSug = byItem.get(f.sub().id());
        Assertions.assertEquals(0, new BigDecimal("2.000").compareTo(subSug.netShortageQty()));

        // RawA: gross 20 (2 Sub * 10) + safety 10 - usable 20 - openPo 5 = 5
        MrpSuggestionResponse rawASug = byItem.get(f.rawA().id());
        Assertions.assertEquals(0, new BigDecimal("5.000").compareTo(rawASug.netShortageQty()));
        Assertions.assertEquals(0, new BigDecimal("5.000").compareTo(rawASug.onOrderQty()));

        // RawB: gross 10 (2 Sub * 5) -> net = 10
        MrpSuggestionResponse rawBSug = byItem.get(f.rawB().id());
        Assertions.assertEquals(0, new BigDecimal("10.000").compareTo(rawBSug.netShortageQty()));

        // Group convert rawA + rawB into ONE Draft PO
        List<PurchaseOrderResponse> createdPos = mrpPlanningService.convertSuggestionsToPurchaseOrders(
                f.org().getId(),
                List.of(
                        new ConvertMrpPoLineRequest(rawASug.id(), f.supplier().id(), null, new BigDecimal("50.00"), f.wh().id()),
                        new ConvertMrpPoLineRequest(rawBSug.id(), f.supplier().id(), null, new BigDecimal("20.00"), f.wh().id())
                ));
        Assertions.assertEquals(1, createdPos.size());
        Assertions.assertEquals(PurchaseOrderStatus.DRAFT, createdPos.get(0).status());
        Assertions.assertEquals(2, createdPos.get(0).items().size());

        // Convert FG into a Draft MO
        List<ProductionOrderResponse> createdMos = mrpPlanningService.convertSuggestionsToProductionOrders(
                f.org().getId(),
                List.of(new ConvertMrpMoLineRequest(fgSug.id(), null, f.wh().id(), f.wh().id())));
        Assertions.assertEquals(1, createdMos.size());
        Assertions.assertEquals(ProductionOrderStatus.DRAFT, createdMos.get(0).getStatus());

        // Dismiss Sub suggestion
        MrpSuggestionResponse dismissed = mrpPlanningService.dismissSuggestion(f.org().getId(), subSug.id());
        Assertions.assertEquals(MrpSuggestionStatus.DISMISSED, dismissed.status());

        // Reload run and verify CONVERTED / DISMISSED statuses persisted
        MrpRunResponse reloaded = mrpPlanningService.getRunById(f.org().getId(), run.id());
        Map<Long, MrpSuggestionResponse> reloadedById = reloaded.suggestions().stream()
                .collect(Collectors.toMap(MrpSuggestionResponse::id, Function.identity()));
        Assertions.assertEquals(MrpSuggestionStatus.CONVERTED, reloadedById.get(rawASug.id()).status());
        Assertions.assertEquals(createdPos.get(0).poNumber(), reloadedById.get(rawASug.id()).convertedRefNumber());
        Assertions.assertEquals(MrpSuggestionStatus.CONVERTED, reloadedById.get(fgSug.id()).status());
        Assertions.assertEquals(createdMos.get(0).getOrderNumber(), reloadedById.get(fgSug.id()).convertedRefNumber());
        Assertions.assertEquals(MrpSuggestionStatus.DISMISSED, reloadedById.get(subSug.id()).status());
    }
}
