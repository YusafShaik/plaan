package com.mandren;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.repository.OrganizationConfigRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.service.*;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@SpringBootTest
@Transactional
class IpqcNcrAndRtvTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository orgConfigRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private SupplierService supplierService;
    @Autowired private ItemService itemService;
    @Autowired private BomService bomService;
    @Autowired private EquipmentService equipmentService;
    @Autowired private WorkCenterService workCenterService;
    @Autowired private RoutingService routingService;
    @Autowired private ProductionOrderService productionOrderService;
    @Autowired private InProcessInspectionService inProcessInspectionService;
    @Autowired private NcrService ncrService;
    @Autowired private InspectionTemplateService inspectionTemplateService;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private GoodsReceiptService goodsReceiptService;
    @Autowired private IncomingInspectionService incomingInspectionService;
    @Autowired private PurchaseInvoiceService purchaseInvoiceService;
    @Autowired private PurchaseDebitNoteService purchaseDebitNoteService;
    @Autowired private StockAvailabilityService stockAvailabilityService;

    private Organization createOrg(String prefix) {
        String s = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name(prefix + " " + s)
                .slug(prefix.toLowerCase() + "-" + s)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());
        orgConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(Set.of("MANUFACTURING", "INVENTORY", "MASTER_DATA", "PROCUREMENT", "FINANCE", "QUALITY"))
                .flowPolicies(OrganizationConfig.FlowPolicies.builder()
                        .incomingQcRequired(true)
                        .finishedGoodsQcRequired(false)
                        .build())
                .build());
        return org;
    }

    @Test
    void mandatoryIpqcBlocksOperationCompletionUntilPassedOrNcrRaised() {
        Organization org = createOrg("IPQC");
        WarehouseResponse wh = warehouseService.createWarehouse(org.getId(),
                new CreateWarehouseRequest("WH-IP", "Main Plant", "BLR", "Plant", true));
        ItemResponse fg = itemService.createItem(org.getId(),
                new CreateItemRequest("FG-IP", "Precision Shaft", null, "FG", null, null, "Nos", null, true));
        ItemResponse raw = itemService.createItem(org.getId(),
                new CreateItemRequest("RAW-IP", "Alloy Bar", null, "RM", null, null, "Nos", null, true));
        bomService.createBom(org.getId(), CreateBomRequest.builder()
                .bomCode("BOM-IP")
                .productId(fg.id())
                .outputQuantity(BigDecimal.ONE)
                .items(List.of(new BomItemRequest(raw.id(), BigDecimal.ONE)))
                .saveAndActivate(true)
                .build());
        EquipmentResponse eq = equipmentService.create(org.getId(),
                new CreateEquipmentRequest("EQ-IP", "Lathe", "Mazak", "QT", null, "Bay 1", null, null, null, null));
        WorkCenterResponse wc = workCenterService.create(org.getId(),
                new CreateWorkCenterRequest("WC-IP", "Turning Cell", null,
                        new BigDecimal("300.00"), new BigDecimal("100.00"), 1, new BigDecimal("8.00"), new BigDecimal("90.00"), eq.id()));

        routingService.create(org.getId(), new CreateRoutingRequest(
                null, fg.id(), "With IPQC", true, false,
                List.of(new RoutingOperationRequest(1, "Precision Bore", wc.id(), new BigDecimal("15.00"), null, true))));

        ProductionOrderResponse mo = productionOrderService.createProductionOrder(org.getId(),
                CreateProductionOrderRequest.builder()
                        .orderDate(LocalDate.now())
                        .productId(fg.id())
                        .productionQuantity(new BigDecimal("5"))
                        .sourceWarehouseId(wh.id())
                        .finishedGoodsWarehouseId(wh.id())
                        .releaseImmediately(true)
                        .build());

        Long opId = mo.getOperations().get(0).id();
        Assertions.assertTrue(mo.getOperations().get(0).ipqcRequired());

        // Cannot complete without IPQC
        Assertions.assertThrows(IllegalStateException.class, () ->
                productionOrderService.completeOperation(org.getId(), mo.getId(), opId, "operator@plaan.local"));

        // FAILED disposition still blocks completion
        InProcessInspectionResponse failedIpqc = inProcessInspectionService.record(org.getId(),
                new RecordIpqcRequest(
                        mo.getId(), opId, LocalDate.now(),
                        new BigDecimal("5"), new BigDecimal("5"), new BigDecimal("4"), new BigDecimal("1"), BigDecimal.ZERO,
                        "Bore 25.00 +/- 0.02", "25.05mm out of tol", IpqcDisposition.FAILED, "Oversized bore"),
                "qa@plaan.local");

        Assertions.assertThrows(IllegalStateException.class, () ->
                productionOrderService.completeOperation(org.getId(), mo.getId(), opId, "operator@plaan.local"));

        // Raising NCR transitions IPQC to NCR_RAISED -> unblocks operation completion
        NonConformanceReportResponse ncr = ncrService.create(org.getId(), new CreateNcrRequest(
                NcrSourceType.IPQC, failedIpqc.id(), failedIpqc.inspectionNumber(), fg.id(),
                null, BigDecimal.ONE, NcrSeverity.MAJOR, "Oversized bore", null, "QA Lead"));
        Assertions.assertEquals(NcrStatus.OPEN, ncr.status());

        ProductionOrderResponse completed = productionOrderService.completeOperation(
                org.getId(), mo.getId(), opId, "operator@plaan.local");
        Assertions.assertEquals(ProductionOrderOperationStatus.COMPLETED, completed.getOperations().get(0).status());
        Assertions.assertEquals(IpqcDisposition.NCR_RAISED, completed.getOperations().get(0).latestIpqcDisposition());
    }

    @Test
    void ncrCapaRequiresRootCauseAndCorrectiveActionBeforeClose() {
        Organization org = createOrg("CAPA");
        ItemResponse part = itemService.createItem(org.getId(),
                new CreateItemRequest("ITM-CP", "Housing Casting", null, "RM", null, null, "Nos", null, true));

        NonConformanceReportResponse ncr = ncrService.create(org.getId(), new CreateNcrRequest(
                NcrSourceType.IQC, null, "IQC-TEST-01", part.id(), "LOT-44",
                new BigDecimal("4"), NcrSeverity.CRITICAL, "Porosity cracks on flange", null, "Quality Mgr"));

        Assertions.assertThrows(IllegalStateException.class, () ->
                ncrService.close(org.getId(), ncr.id(), "qa@plaan.local"));

        ncrService.updateCapa(org.getId(), ncr.id(), new UpdateNcrCapaRequest(
                "Sand mold moisture excess at supplier foundry",
                "100% UT screening + quarantine remaining batch",
                "Add moisture gate check in supplier SOP",
                null, "Quality Mgr", NcrStatus.CAPA_IMPLEMENTED));

        NonConformanceReportResponse closed = ncrService.close(org.getId(), ncr.id(), "director@plaan.local");
        Assertions.assertEquals(NcrStatus.CLOSED, closed.status());
        Assertions.assertNotNull(closed.closedAt());
        Assertions.assertEquals("director@plaan.local", closed.closedBy());
    }

    @Test
    void rtvDebitNoteDeductsRejectedStockReducesInvoicePayableAndGeneratesPdf() {
        Organization org = createOrg("RTV");
        SupplierResponse supplier = supplierService.createSupplier(org.getId(),
                new CreateSupplierRequest("SUP-RTV", "Kaveri Fasteners", null, null, null, null, null, true));
        WarehouseResponse wh = warehouseService.createWarehouse(org.getId(),
                new CreateWarehouseRequest("WH-RTV", "Inbound Store", "BLR", "Store", true));
        ItemResponse item = itemService.createItem(org.getId(),
                new CreateItemRequest("BOLT-RTV", "Hex Bolt M12", null, "RM", null, null, "Nos",
                        null, null, "73181500", new BigDecimal("18.00"), null, null, true, null));

        inspectionTemplateService.create(org.getId(), new CreateInspectionTemplateRequest(
                null, "Bolt IQC", item.id(), InspectionType.INCOMING, null, true,
                List.of(new InspectionTemplateParameterRequest("Thread gauge", "Go/No-Go pass"))));

        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(),
                new CreatePurchaseOrderRequest(null, supplier.id(), wh.id(), LocalDate.now(), null, "PO RTV",
                        PurchaseOrderStatus.ISSUED,
                        List.of(new PurchaseOrderItemRequest(item.id(), new BigDecimal("50.000"), new BigDecimal("100.00")))));

        GoodsReceiptResponse draftGrn = goodsReceiptService.createGoodsReceipt(org.getId(),
                new CreateGoodsReceiptRequest(null, po.id(), LocalDate.now(), "DN-50", null, GoodsReceiptStatus.DRAFT,
                        List.of(new GoodsReceiptItemRequest(po.items().get(0).id(), item.id(), new BigDecimal("50.000")))));
        GoodsReceiptResponse grn = goodsReceiptService.postGoodsReceipt(org.getId(), draftGrn.id());

        PurchaseInvoiceResponse invoice = purchaseInvoiceService.createPurchaseInvoice(org.getId(),
                new CreatePurchaseInvoiceRequest(
                        null, "SUP-INV-77", LocalDate.now(), LocalDate.now().plusDays(30),
                        grn.id(), null, null, null, null, "Full GRN bill",
                        PurchaseInvoiceStatus.POSTED,
                        List.of(new PurchaseInvoiceItemRequest(grn.items().get(0).id(), item.id(), new BigDecimal("100.00")))));
        Assertions.assertEquals(0, new BigDecimal("5900.00").compareTo(invoice.outstandingAmount()));

        IncomingInspectionResponse pendingIqc = incomingInspectionService
                .getInspections(org.getId(), null, IncomingInspectionStatus.PENDING, PageRequest.of(0, 5))
                .content().get(0);
        IncomingInspectionResponse completedIqc = incomingInspectionService.complete(org.getId(), pendingIqc.id(), null,
                new UpdateIncomingInspectionRequest(LocalDate.now(), new BigDecimal("20.000"), "30 bolts stripped thread",
                        true,
                        List.of(new IncomingInspectionParameterResultRequest(pendingIqc.parameters().get(0).id(), InspectionParameterResult.FAIL))));

        Assertions.assertEquals(0, new BigDecimal("30.000").compareTo(completedIqc.rejectedQuantity()));
        Assertions.assertEquals(0, new BigDecimal("50.000").compareTo(stockAvailabilityService.getOnHand(org.getId(), item.id(), wh.id())));
        Assertions.assertEquals(0, new BigDecimal("20.000").compareTo(stockAvailabilityService.getAvailable(org.getId(), item.id(), wh.id())));

        PurchaseDebitNoteResponse dn = purchaseDebitNoteService.createRtvDebitNote(org.getId(),
                new CreateRtvDebitNoteRequest(
                        LocalDate.now(), supplier.id(), invoice.id(), completedIqc.id(), wh.id(),
                        "Return 30 rejected bolts", "Sent back on DC-99",
                        List.of(new CreateRtvDebitNoteRequest.RtvLineRequest(
                                item.id(), invoice.items().get(0).id(), new BigDecimal("30.000"), null, null, null))));

        Assertions.assertEquals(PurchaseDebitNoteStatus.POSTED, dn.status());
        Assertions.assertEquals(0, new BigDecimal("3540.00").compareTo(dn.totalAmount()));

        // Stock ledger balanced: 50 - 30 returned = 20 onHand, 0 rejected remaining, 20 still available!
        Assertions.assertEquals(0, new BigDecimal("20.000").compareTo(stockAvailabilityService.getOnHand(org.getId(), item.id(), wh.id())));
        Assertions.assertEquals(0, new BigDecimal("20.000").compareTo(stockAvailabilityService.getAvailable(org.getId(), item.id(), wh.id())));

        // Supplier invoice payable reduced: 5900.00 - 3540.00 = 2360.00
        PurchaseInvoiceResponse refreshedInv = purchaseInvoiceService.getPurchaseInvoiceById(org.getId(), invoice.id());
        Assertions.assertEquals(0, new BigDecimal("2360.00").compareTo(refreshedInv.outstandingAmount()));

        byte[] pdf = purchaseDebitNoteService.generatePdf(org.getId(), dn.id());
        Assertions.assertTrue(pdf.length > 200);
        Assertions.assertEquals("%PDF-", new String(pdf, 0, 5, StandardCharsets.US_ASCII));
    }
}
