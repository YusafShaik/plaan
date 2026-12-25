package com.mandren;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.BomItemRequest;
import com.mandren.dto.request.CreateBomRequest;
import com.mandren.dto.request.CreateItemRequest;
import com.mandren.dto.request.CreateOpeningStockRequest;
import com.mandren.dto.request.CreateProductionOrderRequest;
import com.mandren.dto.request.CreateWarehouseRequest;
import com.mandren.dto.request.OpeningStockItemRequest;
import com.mandren.dto.response.BomResponse;
import com.mandren.dto.response.ItemResponse;
import com.mandren.dto.response.MaterialRequirementPreviewResponse;
import com.mandren.dto.response.ProductionOrderItemResponse;
import com.mandren.dto.response.ProductionOrderResponse;
import com.mandren.entity.BomStatus;
import com.mandren.entity.Organization;
import com.mandren.repository.OrganizationRepository;
import com.mandren.service.BomService;
import com.mandren.service.ItemService;
import com.mandren.service.OpeningStockService;
import com.mandren.service.ProductionOrderService;
import com.mandren.service.WarehouseService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@SpringBootTest
@Transactional
class BomExplosionAndCycleTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private ItemService itemService;
    @Autowired private BomService bomService;
    @Autowired private ProductionOrderService productionOrderService;
    @Autowired private WarehouseService warehouseService;
    @Autowired private OpeningStockService openingStockService;

    private Organization newOrg() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        return organizationRepository.save(Organization.builder()
                .name("BOM Test Org " + s)
                .slug("bom-test-" + s)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());
    }

    private ItemResponse newItem(Long orgId, String code, String name) {
        return itemService.createItem(orgId, new CreateItemRequest(
                code, name, null, "General", null, "GEN-", "NOS", null, true));
    }

    @Test
    void activateBomRejectsIndirectCircularCycle() {
        Organization org = newOrg();
        Long orgId = org.getId();
        ItemResponse a = newItem(orgId, "CYC-A", "Item A");
        ItemResponse b = newItem(orgId, "CYC-B", "Item B");
        ItemResponse c = newItem(orgId, "CYC-C", "Item C");

        // B -> A (active)
        bomService.createBom(orgId, CreateBomRequest.builder()
                .productId(b.id())
                .outputQuantity(BigDecimal.ONE)
                .saveAndActivate(true)
                .items(List.of(new BomItemRequest(a.id(), BigDecimal.ONE)))
                .build());

        // C -> B (active)
        bomService.createBom(orgId, CreateBomRequest.builder()
                .productId(c.id())
                .outputQuantity(BigDecimal.ONE)
                .saveAndActivate(true)
                .items(List.of(new BomItemRequest(b.id(), BigDecimal.ONE)))
                .build());

        // Draft A -> C: creating draft succeeds, activating A closes cycle A -> C -> B -> A and must fail
        BomResponse draftA = bomService.createBom(orgId, CreateBomRequest.builder()
                .productId(a.id())
                .outputQuantity(BigDecimal.ONE)
                .saveAndActivate(false)
                .items(List.of(new BomItemRequest(c.id(), BigDecimal.ONE)))
                .build());
        Assertions.assertEquals(BomStatus.DRAFT, draftA.getStatus());

        IllegalArgumentException err = Assertions.assertThrows(IllegalArgumentException.class,
                () -> bomService.activateBom(orgId, draftA.getId()));
        Assertions.assertTrue(err.getMessage().contains("Circular BOM dependency"));
    }

    @Test
    void explodeBomAppliesYieldAndCompoundsAcrossLevels() {
        Organization org = newOrg();
        Long orgId = org.getId();
        ItemResponse top = newItem(orgId, "YLD-TOP", "Top Product");
        ItemResponse sub = newItem(orgId, "YLD-SUB", "Sub Assembly");
        ItemResponse raw = newItem(orgId, "YLD-RAW", "Raw Sheet");

        // Sub BOM: 50% yield, 1 Raw -> 1 Sub (building 100 good Sub needs 200 Raw)
        bomService.createBom(orgId, CreateBomRequest.builder()
                .productId(sub.id())
                .outputQuantity(BigDecimal.ONE)
                .expectedYieldPercent(new BigDecimal("50.00"))
                .saveAndActivate(true)
                .items(List.of(new BomItemRequest(raw.id(), BigDecimal.ONE)))
                .build());

        // Top BOM: 80% yield, 1 Sub -> 1 Top (building 80 good Top needs 100 Sub -> 200 Raw)
        bomService.createBom(orgId, CreateBomRequest.builder()
                .productId(top.id())
                .outputQuantity(BigDecimal.ONE)
                .expectedYieldPercent(new BigDecimal("80.00"))
                .saveAndActivate(true)
                .items(List.of(new BomItemRequest(sub.id(), BigDecimal.ONE)))
                .build());

        MaterialRequirementPreviewResponse preview =
                productionOrderService.previewRequirements(orgId, top.id(), new BigDecimal("80"));
        Assertions.assertEquals(1, preview.getItems().size());
        Assertions.assertEquals(raw.id(), preview.getItems().get(0).getMaterialId());
        Assertions.assertEquals(0, new BigDecimal("200.0000").compareTo(preview.getItems().get(0).getRequiredQuantity()));
    }

    @Test
    void stockedSubAssemblyNetsAgainstAvailableStockWhilePhantomExplodesFully() {
        Organization org = newOrg();
        Long orgId = org.getId();
        var rawWh = warehouseService.createWarehouse(orgId, new CreateWarehouseRequest(
                null, "Shop Stores", "STR", null, true));
        var fgWh = warehouseService.createWarehouse(orgId, new CreateWarehouseRequest(
                null, "FG Store", "FGS", null, true));

        ItemResponse top = newItem(orgId, "NET-TOP", "Final Cabinet");
        ItemResponse subStocked = newItem(orgId, "NET-SUB", "Door Sub-Assembly");
        ItemResponse rawWood = newItem(orgId, "NET-RAW", "Timber Plank");

        // Sub BOM (stocked: phantom = false): 2 Timber per Door
        BomResponse subBom = bomService.createBom(orgId, CreateBomRequest.builder()
                .productId(subStocked.id())
                .outputQuantity(BigDecimal.ONE)
                .phantom(false)
                .saveAndActivate(true)
                .items(List.of(new BomItemRequest(rawWood.id(), new BigDecimal("2"))))
                .build());

        // Top BOM: 1 Door per Cabinet
        bomService.createBom(orgId, CreateBomRequest.builder()
                .productId(top.id())
                .outputQuantity(BigDecimal.ONE)
                .saveAndActivate(true)
                .items(List.of(new BomItemRequest(subStocked.id(), BigDecimal.ONE)))
                .build());

        // Stock 30 Doors in source warehouse
        openingStockService.createOpeningStock(orgId, CreateOpeningStockRequest.builder()
                .openingDate(LocalDate.now())
                .warehouseId(rawWh.id())
                .postImmediately(true)
                .items(List.of(new OpeningStockItemRequest(subStocked.id(), new BigDecimal("30"))))
                .build());

        // Production Order for 50 Cabinets -> consumes 30 stocked Doors and explodes only net 20 * 2 = 40 Timber
        ProductionOrderResponse stockedMo = productionOrderService.createProductionOrder(orgId,
                CreateProductionOrderRequest.builder()
                        .orderDate(LocalDate.now())
                        .productId(top.id())
                        .productionQuantity(new BigDecimal("50"))
                        .sourceWarehouseId(rawWh.id())
                        .finishedGoodsWarehouseId(fgWh.id())
                        .releaseImmediately(false)
                        .build());

        Map<Long, BigDecimal> reqByItem = stockedMo.getItems().stream()
                .collect(Collectors.toMap(ProductionOrderItemResponse::getMaterialId, ProductionOrderItemResponse::getRequiredQuantity));
        Assertions.assertEquals(0, new BigDecimal("30.0000").compareTo(reqByItem.get(subStocked.id())));
        Assertions.assertEquals(0, new BigDecimal("40.0000").compareTo(reqByItem.get(rawWood.id())));

        // Switch Sub BOM to phantom = true -> must ignore 30 stocked Doors and explode full 50 * 2 = 100 Timber
        bomService.deactivateBom(orgId, subBom.getId());
        bomService.createBom(orgId, CreateBomRequest.builder()
                .productId(subStocked.id())
                .outputQuantity(BigDecimal.ONE)
                .phantom(true)
                .saveAndActivate(true)
                .items(List.of(new BomItemRequest(rawWood.id(), new BigDecimal("2"))))
                .build());

        ProductionOrderResponse phantomMo = productionOrderService.createProductionOrder(orgId,
                CreateProductionOrderRequest.builder()
                        .orderDate(LocalDate.now())
                        .productId(top.id())
                        .productionQuantity(new BigDecimal("50"))
                        .sourceWarehouseId(rawWh.id())
                        .finishedGoodsWarehouseId(fgWh.id())
                        .releaseImmediately(false)
                        .build());

        Map<Long, BigDecimal> phantomReq = phantomMo.getItems().stream()
                .collect(Collectors.toMap(ProductionOrderItemResponse::getMaterialId, ProductionOrderItemResponse::getRequiredQuantity));
        Assertions.assertNull(phantomReq.get(subStocked.id()));
        Assertions.assertEquals(0, new BigDecimal("100.0000").compareTo(phantomReq.get(rawWood.id())));
    }
}
