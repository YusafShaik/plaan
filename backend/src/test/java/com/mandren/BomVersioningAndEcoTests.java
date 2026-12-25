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
@Transactional
class BomVersioningAndEcoTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository orgConfigRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private ItemService itemService;
    @Autowired private BomService bomService;
    @Autowired private EcoService ecoService;
    @Autowired private ProductionOrderService productionOrderService;

    private Organization newOrg() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("ECO Org " + s)
                .slug("eco-org-" + s)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());
        orgConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(java.util.Set.of("MANUFACTURING", "INVENTORY", "MASTER_DATA"))
                .flowPolicies(OrganizationConfig.FlowPolicies.builder().build())
                .build());
        return org;
    }

    private ItemResponse newItem(Long orgId, String code, String name) {
        return itemService.createItem(orgId, new CreateItemRequest(
                code, name, null, "General", null, "GEN-", "NOS", null, true));
    }

    @Test
    void cloneRevisionDiffFutureEffectiveCoexistenceAndMoSelection() {
        Organization org = newOrg();
        Long orgId = org.getId();
        WarehouseResponse wh = warehouseService.createWarehouse(orgId, new CreateWarehouseRequest(
                "WH-ECO", "Main Plant", "BLR", "Plant", true));

        ItemResponse fg = newItem(orgId, "FG-ECO", "Servo Actuator");
        ItemResponse mKeep = newItem(orgId, "MAT-KEEP", "Housing");
        ItemResponse mChange = newItem(orgId, "MAT-CHG", "Bolt M6");
        ItemResponse mRemove = newItem(orgId, "MAT-OLD", "Brass Spacer");
        ItemResponse mAdd = newItem(orgId, "MAT-NEW", "Steel Shim");

        // Rev A active today
        BomResponse revA = bomService.createBom(orgId, CreateBomRequest.builder()
                .productId(fg.id())
                .revision("Rev A")
                .effectiveFrom(LocalDate.now().minusDays(5))
                .outputQuantity(BigDecimal.ONE)
                .expectedYieldPercent(new BigDecimal("100.00"))
                .items(List.of(
                        new BomItemRequest(mKeep.id(), new BigDecimal("1.0000")),
                        new BomItemRequest(mChange.id(), new BigDecimal("4.0000")),
                        new BomItemRequest(mRemove.id(), new BigDecimal("2.0000"))
                ))
                .saveAndActivate(true)
                .build());
        Assertions.assertEquals("Rev A", revA.getRevision());
        Assertions.assertTrue(revA.isDefaultBom());

        // Clone Rev A -> Draft Rev B
        BomResponse revB = bomService.cloneRevision(orgId, revA.getId(), new CloneBomRevisionRequest(null, null, "RoHS upgrade"));
        Assertions.assertEquals(BomStatus.DRAFT, revB.getStatus());
        Assertions.assertEquals("Rev B", revB.getRevision());
        Assertions.assertEquals(revA.getId(), revB.getParentBomId());
        Assertions.assertFalse(revB.isDefaultBom());

        // Modify Draft Rev B: keep mKeep (1), change mChange (4 -> 6), remove mRemove, add mAdd (3), yield -> 95%
        revB = bomService.updateBom(orgId, revB.getId(), UpdateBomRequest.builder()
                .productId(fg.id())
                .outputQuantity(BigDecimal.ONE)
                .expectedYieldPercent(new BigDecimal("95.00"))
                .saveAndActivate(false)
                .items(List.of(
                        new BomItemRequest(mKeep.id(), new BigDecimal("1.0000")),
                        new BomItemRequest(mChange.id(), new BigDecimal("6.0000")),
                        new BomItemRequest(mAdd.id(), new BigDecimal("3.0000"))
                ))
                .build());

        // Verify Diff API
        BomDiffResponse diff = bomService.diffBoms(orgId, revA.getId(), revB.getId());
        Assertions.assertEquals(1, diff.addedCount());
        Assertions.assertEquals(1, diff.removedCount());
        Assertions.assertEquals(1, diff.changedCount());
        Assertions.assertEquals(1, diff.unchangedCount());
        Assertions.assertEquals(0, new BigDecimal("95.00").compareTo(diff.toExpectedYieldPercent()));

        Map<Long, BomDiffResponse.BomDiffLine> byMat = diff.lines().stream()
                .collect(Collectors.toMap(BomDiffResponse.BomDiffLine::materialId, Function.identity()));
        Assertions.assertEquals(BomDiffResponse.DiffType.ADDED, byMat.get(mAdd.id()).changeType());
        Assertions.assertEquals(BomDiffResponse.DiffType.REMOVED, byMat.get(mRemove.id()).changeType());
        Assertions.assertEquals(BomDiffResponse.DiffType.CHANGED, byMat.get(mChange.id()).changeType());
        Assertions.assertEquals(0, new BigDecimal("2.0000").compareTo(byMat.get(mChange.id()).deltaQuantity()));

        // Create ECO and verify unapproved cannot be implemented
        LocalDate futureCutover = LocalDate.now().plusDays(10);
        EcoResponse eco = ecoService.createEco(orgId, new CreateEcoRequest(
                fg.id(), revA.getId(), revB.getId(),
                "Replace spacer with steel shim", "Changed fastener count and shim", "Test open stock",
                futureCutover));
        Assertions.assertEquals(EcoStatus.DRAFT, eco.status());

        Long ecoId = eco.id();
        Assertions.assertThrows(IllegalStateException.class,
                () -> ecoService.implementEco(orgId, ecoId, null, "eng1"));

        eco = ecoService.submitForReview(orgId, eco.id());
        Assertions.assertEquals(EcoStatus.IN_REVIEW, eco.status());

        eco = ecoService.approveEco(orgId, eco.id(), "lead-eng");
        Assertions.assertEquals(EcoStatus.APPROVED, eco.status());

        // Implement with future cutover: Rev A stays active through day +9, Rev B activates effective day +10
        EcoResponse implemented = ecoService.implementEco(orgId, eco.id(), futureCutover, "release-eng");
        Assertions.assertEquals(EcoStatus.IMPLEMENTED, implemented.status());

        BomResponse revAAfter = bomService.getBomById(orgId, revA.getId());
        BomResponse revBAfter = bomService.getBomById(orgId, revB.getId());
        Assertions.assertEquals(BomStatus.ACTIVE, revAAfter.getStatus());
        Assertions.assertEquals(futureCutover.minusDays(1), revAAfter.getEffectiveTo());
        Assertions.assertEquals(BomStatus.ACTIVE, revBAfter.getStatus());
        Assertions.assertEquals(futureCutover, revBAfter.getEffectiveFrom());

        // MO scheduled BEFORE cutover auto-selects Rev A
        ProductionOrderResponse moBefore = productionOrderService.createProductionOrder(orgId, CreateProductionOrderRequest.builder()
                .orderDate(LocalDate.now())
                .plannedStartDate(LocalDate.now().plusDays(2))
                .productId(fg.id())
                .productionQuantity(new BigDecimal("2.0000"))
                .sourceWarehouseId(wh.id())
                .finishedGoodsWarehouseId(wh.id())
                .build());
        Assertions.assertEquals(revA.getId(), moBefore.getBomId());
        Assertions.assertEquals("Rev A", moBefore.getBomRevision());

        // MO scheduled ON/AFTER cutover auto-selects Rev B
        ProductionOrderResponse moAfter = productionOrderService.createProductionOrder(orgId, CreateProductionOrderRequest.builder()
                .orderDate(LocalDate.now())
                .plannedStartDate(futureCutover.plusDays(1))
                .productId(fg.id())
                .productionQuantity(new BigDecimal("2.0000"))
                .sourceWarehouseId(wh.id())
                .finishedGoodsWarehouseId(wh.id())
                .build());
        Assertions.assertEquals(revB.getId(), moAfter.getBomId());
        Assertions.assertEquals("Rev B", moAfter.getBomRevision());
    }

    @Test
    void ecoImplementationValidatesCycleAndImmediateCutoverRetiresOldRevision() {
        Organization org = newOrg();
        Long orgId = org.getId();
        ItemResponse a = newItem(orgId, "CYC-ECO-A", "Parent Assembly");
        ItemResponse b = newItem(orgId, "CYC-ECO-B", "Sub-Assembly");
        ItemResponse raw = newItem(orgId, "CYC-ECO-RAW", "Raw Plate");

        // Sub B -> Raw
        bomService.createBom(orgId, CreateBomRequest.builder()
                .productId(b.id())
                .outputQuantity(BigDecimal.ONE)
                .saveAndActivate(true)
                .items(List.of(new BomItemRequest(raw.id(), BigDecimal.ONE)))
                .build());

        // Parent A Rev A -> Raw
        BomResponse parentRevA = bomService.createBom(orgId, CreateBomRequest.builder()
                .productId(a.id())
                .revision("Rev A")
                .outputQuantity(BigDecimal.ONE)
                .saveAndActivate(true)
                .items(List.of(new BomItemRequest(raw.id(), new BigDecimal("2.0000"))))
                .build());

        // Clone Sub B Rev B introducing cycle B -> A! Wait: Sub B Rev A is consumed by nobody,
        // if Parent A Rev B uses Sub B, fine; then clone Sub B to use Parent A -> cycle B -> A -> B
        BomResponse parentRevB = bomService.cloneRevision(orgId, parentRevA.getId(), null);
        parentRevB = bomService.updateBom(orgId, parentRevB.getId(), UpdateBomRequest.builder()
                .productId(a.id())
                .outputQuantity(BigDecimal.ONE)
                .saveAndActivate(false)
                .items(List.of(new BomItemRequest(b.id(), BigDecimal.ONE)))
                .build());

        EcoResponse validEco = ecoService.createEco(orgId, new CreateEcoRequest(
                a.id(), parentRevA.getId(), parentRevB.getId(), "Use sub-assembly", null, null, LocalDate.now()));
        validEco = ecoService.approveEco(orgId, validEco.id(), "approver");
        // Immediate cutover (today) retires parentRevA -> INACTIVE and promotes parentRevB -> ACTIVE & default
        ecoService.implementEco(orgId, validEco.id(), LocalDate.now(), "implementer");

        BomResponse revAAfter = bomService.getBomById(orgId, parentRevA.getId());
        BomResponse revBAfter = bomService.getBomById(orgId, parentRevB.getId());
        Assertions.assertEquals(BomStatus.INACTIVE, revAAfter.getStatus());
        Assertions.assertFalse(revAAfter.isDefaultBom());
        Assertions.assertEquals(BomStatus.ACTIVE, revBAfter.getStatus());
        Assertions.assertTrue(revBAfter.isDefaultBom());

        // Now clone Sub B into Draft Rev B that references Parent A -> forms cycle B -> A -> B
        BomResponse subRevA = bomService.getActiveBomForProduct(orgId, b.id());
        BomResponse subCyclicDraft = bomService.cloneRevision(orgId, subRevA.getId(), null);
        subCyclicDraft = bomService.updateBom(orgId, subCyclicDraft.getId(), UpdateBomRequest.builder()
                .productId(b.id())
                .outputQuantity(BigDecimal.ONE)
                .saveAndActivate(false)
                .items(List.of(new BomItemRequest(a.id(), BigDecimal.ONE)))
                .build());

        EcoResponse cyclicEco = ecoService.createEco(orgId, new CreateEcoRequest(
                b.id(), subRevA.getId(), subCyclicDraft.getId(), "Cyclic test", null, null, LocalDate.now()));
        cyclicEco = ecoService.approveEco(orgId, cyclicEco.id(), "approver");
        Long cyclicId = cyclicEco.id();
        IllegalArgumentException err = Assertions.assertThrows(IllegalArgumentException.class,
                () -> ecoService.implementEco(orgId, cyclicId, LocalDate.now(), "implementer"));
        Assertions.assertTrue(err.getMessage().contains("Circular BOM dependency"));
    }
}
