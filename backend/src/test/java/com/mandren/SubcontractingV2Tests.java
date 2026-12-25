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
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@SpringBootTest
@Transactional
class SubcontractingV2Tests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository orgConfigRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private ItemService itemService;
    @Autowired private SupplierService supplierService;
    @Autowired private OpeningStockService openingStockService;
    @Autowired private SubcontractOrderService subcontractOrderService;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private StockMovementRepository stockMovementRepository;
    @Autowired private StockAvailabilityService stockAvailabilityService;

    @Test
    void threePartialReceiptsLotTrackingServicePoAndSec143Challan() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("SC2 Org " + s)
                .slug("sc2-org-" + s)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());
        orgConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(Set.of("MANUFACTURING", "PROCUREMENT", "INVENTORY", "MASTER_DATA"))
                .flowPolicies(OrganizationConfig.FlowPolicies.builder().incomingQcRequired(false).build())
                .workspaceSettings(OrganizationConfig.WorkspaceSettings.builder()
                        .taxEnabled(true)
                        .gstin("29ABCDE1234F1Z5")
                        .defaultGstPercent(18.0)
                        .build())
                .build());

        WarehouseResponse wh = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-" + s, "Main Shop", "BLR", "Plant", true));
        SupplierResponse sup = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                null, "Precision Platers " + s, null, null, null, "Peenya Ind Area", "29XYZAB5678G1Z2", true));

        ItemResponse raw = itemService.createItem(org.getId(), new CreateItemRequest(
                "RAW-" + s, "Stamped Bracket", null, "Raw Material", null, null, "Nos",
                null, null, "7208", new BigDecimal("18.00"), null, "Bracket",
                null, null, null, null, true, null));
        ItemResponse plated = itemService.createItem(org.getId(), new CreateItemRequest(
                "FG-" + s, "Zinc Plated Bracket", null, "Finished Goods", null, null, "Nos",
                null, null, "7326", new BigDecimal("18.00"), null, "Plated",
                null, null, null, null, true, null));

        openingStockService.createOpeningStock(org.getId(), CreateOpeningStockRequest.builder()
                .warehouseId(wh.id())
                .openingDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(new OpeningStockItemRequest(
                        raw.id(), new BigDecimal("200.000"), "LOT-RAW-1", null, new BigDecimal("50.00"))))
                .build());

        // Job for 100 plated brackets @ 25.00/unit service charge
        SubcontractOrderResponse job = subcontractOrderService.create(org.getId(),
                new CreateSubcontractOrderRequest(
                        null, sup.id(), wh.id(), wh.id(), LocalDate.now(), LocalDate.now().plusDays(15),
                        "Zinc plating", new BigDecimal("25.00"), null, null, "LOT-OUT-01", null,
                        List.of(new SubcontractLineRequest(raw.id(), new BigDecimal("100.000"), "LOT-OUT-01", null)),
                        List.of(new SubcontractLineRequest(plated.id(), new BigDecimal("100.000")))
                ));
        Long outId = job.outputs().get(0).id();

        SubcontractOrderResponse issued = subcontractOrderService.issue(org.getId(), job.id());
        Assertions.assertEquals(SubcontractOrderStatus.ISSUED, issued.status());
        Assertions.assertNotNull(issued.challanNumber());

        // Verify Sec. 143 Challan PDF generates cleanly
        byte[] challanPdf = subcontractOrderService.generateSec143ChallanPdf(org.getId(), job.id());
        Assertions.assertTrue(new String(challanPdf, 0, 5, StandardCharsets.US_ASCII).startsWith("%PDF-"));

        // Partial Receipt 1: 40 accepted with Lot L1
        SubcontractOrderResponse rec1 = subcontractOrderService.receive(org.getId(), job.id(),
                new ReceiveSubcontractOrderRequest(
                        LocalDate.now(), "L1", LocalDate.now().plusDays(90), "Batch 1",
                        List.of(new ReceiveSubcontractOrderRequest.ReceiveLine(outId, new BigDecimal("40.000")))
                ));
        Assertions.assertEquals(SubcontractOrderStatus.PARTIALLY_RECEIVED, rec1.status());
        Assertions.assertEquals(0, new BigDecimal("60.000").compareTo(rec1.outputs().get(0).remainingQuantity()));
        Assertions.assertEquals(1, rec1.receipts().size());

        // Partial Receipt 2: 40 accepted with Lot L2
        SubcontractOrderResponse rec2 = subcontractOrderService.receive(org.getId(), job.id(),
                new ReceiveSubcontractOrderRequest(
                        LocalDate.now(), "L2", LocalDate.now().plusDays(120), "Batch 2",
                        List.of(new ReceiveSubcontractOrderRequest.ReceiveLine(outId, new BigDecimal("40.000")))
                ));
        Assertions.assertEquals(SubcontractOrderStatus.PARTIALLY_RECEIVED, rec2.status());
        Assertions.assertEquals(0, new BigDecimal("20.000").compareTo(rec2.outputs().get(0).remainingQuantity()));

        // Partial Receipt 3: 15 accepted + 3 rejected + 2 scrap = 20 remaining -> closes job COMPLETED!
        SubcontractOrderResponse rec3 = subcontractOrderService.receive(org.getId(), job.id(),
                new ReceiveSubcontractOrderRequest(
                        LocalDate.now(), "L3", null, "Final lot",
                        List.of(new ReceiveSubcontractOrderRequest.ReceiveLine(
                                outId, new BigDecimal("15.000"), new BigDecimal("3.000"), new BigDecimal("2.000"), "L3", null))
                ));
        Assertions.assertEquals(SubcontractOrderStatus.COMPLETED, rec3.status());
        Assertions.assertEquals(0, BigDecimal.ZERO.compareTo(rec3.outputs().get(0).remainingQuantity()));
        Assertions.assertEquals(0, new BigDecimal("95.000").compareTo(rec3.outputs().get(0).receivedQuantity()));
        Assertions.assertEquals(0, new BigDecimal("3.000").compareTo(rec3.outputs().get(0).rejectedQuantity()));
        Assertions.assertEquals(0, new BigDecimal("2.000").compareTo(rec3.outputs().get(0).scrapQuantity()));
        Assertions.assertEquals(3, rec3.receipts().size());

        // Accepted 95 units arrived in inventory
        Assertions.assertEquals(0, new BigDecimal("95.000").compareTo(
                stockAvailabilityService.getOnHand(org.getId(), plated.id(), wh.id())));

        // Verify Service PO auto-generated with 18% GST: 95 * 25.00 = 2375.00 + 427.50 GST = 2802.50
        SubcontractOrderResponse linked = subcontractOrderService.generateServicePurchaseOrder(org.getId(), job.id(), null);
        Assertions.assertNotNull(linked.linkedPurchaseOrderId());
        PurchaseOrderResponse servicePo = purchaseOrderService.getPurchaseOrderById(org.getId(), linked.linkedPurchaseOrderId());
        Assertions.assertEquals(0, new BigDecimal("2375.00").compareTo(servicePo.subtotal()));
        Assertions.assertEquals(0, new BigDecimal("427.50").compareTo(servicePo.taxAmount()));
        Assertions.assertEquals(0, new BigDecimal("2802.50").compareTo(servicePo.totalAmount()));
    }

    @Test
    void vendorStockAgingReportBucketsMaterialHeldAtVendors() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("Aging Org " + s)
                .slug("aging-org-" + s)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());
        orgConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(Set.of("MANUFACTURING", "INVENTORY", "MASTER_DATA"))
                .flowPolicies(OrganizationConfig.FlowPolicies.builder().incomingQcRequired(false).build())
                .build());

        WarehouseResponse wh = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-" + s, "Main", "BLR", "Plant", true));
        SupplierResponse sup = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                null, "Heat Treat Vendor " + s, null, null, null, null, null, true));
        ItemResponse raw = itemService.createItem(org.getId(), new CreateItemRequest(
                "RAW-" + s, "Cast Blank", null, "Raw Material", null, null, "Nos", "Cast", true));
        ItemResponse fin = itemService.createItem(org.getId(), new CreateItemRequest(
                "FIN-" + s, "Hardened Shaft", null, "Finished Goods", null, null, "Nos", "Shaft", true));

        openingStockService.createOpeningStock(org.getId(), CreateOpeningStockRequest.builder()
                .warehouseId(wh.id())
                .openingDate(LocalDate.now().minusDays(420))
                .postImmediately(true)
                .items(List.of(new OpeningStockItemRequest(
                        raw.id(), new BigDecimal("100.000"), null, null, new BigDecimal("40.00"))))
                .build());

        // Recent job (10d ago, half received) -> 0-30 days bucket, 50% pending = 20 held
        SubcontractOrderResponse j1 = subcontractOrderService.create(org.getId(), new CreateSubcontractOrderRequest(
                null, sup.id(), wh.id(), wh.id(), LocalDate.now().minusDays(10), null, null,
                null, "CH-REC", LocalDate.now().minusDays(10), "LOT-1", null,
                List.of(new SubcontractLineRequest(raw.id(), new BigDecimal("40.000"))),
                List.of(new SubcontractLineRequest(fin.id(), new BigDecimal("40.000")))
        ));
        subcontractOrderService.issue(org.getId(), j1.id());
        subcontractOrderService.receive(org.getId(), j1.id(), new ReceiveSubcontractOrderRequest(
                List.of(new ReceiveSubcontractOrderRequest.ReceiveLine(j1.outputs().get(0).id(), new BigDecimal("20.000")))));

        // Overdue job (400d ago) -> 180+ days bucket, exceeds Sec 143 1-year limit!
        SubcontractOrderResponse j2 = subcontractOrderService.create(org.getId(), new CreateSubcontractOrderRequest(
                null, sup.id(), wh.id(), wh.id(), LocalDate.now().minusDays(400), null, null,
                null, "CH-OLD", LocalDate.now().minusDays(400), "LOT-OLD", null,
                List.of(new SubcontractLineRequest(raw.id(), new BigDecimal("30.000"))),
                List.of(new SubcontractLineRequest(fin.id(), new BigDecimal("30.000")))
        ));
        subcontractOrderService.issue(org.getId(), j2.id());

        List<VendorStockAgingRowResponse> aging = subcontractOrderService.getVendorAgingReport(org.getId());
        Assertions.assertEquals(2, aging.size());

        VendorStockAgingRowResponse rowRecent = aging.stream()
                .filter(r -> r.subcontractOrderId().equals(j1.id())).findFirst().orElseThrow();
        Assertions.assertEquals("0-30 days", rowRecent.ageBucket());
        Assertions.assertFalse(rowRecent.exceedsSec143Limit());
        Assertions.assertEquals(0, new BigDecimal("20.000").compareTo(rowRecent.estimatedMaterialHeldQty()));

        VendorStockAgingRowResponse rowOld = aging.stream()
                .filter(r -> r.subcontractOrderId().equals(j2.id())).findFirst().orElseThrow();
        Assertions.assertEquals("180+ days", rowOld.ageBucket());
        Assertions.assertTrue(rowOld.exceedsSec143Limit());
        Assertions.assertEquals(0, new BigDecimal("30.000").compareTo(rowOld.estimatedMaterialHeldQty()));
    }
}
