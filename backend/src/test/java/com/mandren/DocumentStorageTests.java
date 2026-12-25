package com.mandren;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.*;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@SpringBootTest
@Transactional
class DocumentStorageTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository orgConfigRepository;
    @Autowired private DocumentAttachmentService documentService;
    @Autowired private ObjectStorageService objectStorageService;
    @Autowired private ItemService itemService;
    @Autowired private BomService bomService;
    @Autowired private WarehouseService warehouseService;
    @Autowired private EquipmentService equipmentService;
    @Autowired private WorkCenterService workCenterService;
    @Autowired private RoutingService routingService;
    @Autowired private ProductionOrderService productionOrderService;
    @Autowired private SupplierService supplierService;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private GoodsReceiptService goodsReceiptService;
    @Autowired private PurchaseInvoiceService purchaseInvoiceService;
    @Autowired private PurchaseInvoiceRepository purchaseInvoiceRepository;
    @Autowired private ExpenseCategoryRepository expenseCategoryRepository;
    @Autowired private ExpenseRepository expenseRepository;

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
                .flowPolicies(OrganizationConfig.FlowPolicies.builder().build())
                .build());
        return org;
    }

    @Test
    void storeBytesRevisionTrackingAndPresignedTenantIsolation() {
        Organization orgA = createOrg("DOCA");
        Organization orgB = createOrg("DOCB");

        ItemResponse part = itemService.createItem(orgA.getId(), new CreateItemRequest(
                "DRW-01", "Machined Housing", null, "FG", null, null, "Nos", null, true));

        byte[] revABytes = "%PDF-1.4 Rev A drawing".getBytes(StandardCharsets.UTF_8);
        byte[] revBBytes = "%PDF-1.4 Rev B drawing updated tolerance".getBytes(StandardCharsets.UTF_8);

        DocumentAttachmentResponse revA = documentService.storeBytes(
                orgA.getId(), DocumentEntityType.ITEM, part.id(),
                "housing.pdf", "application/pdf", revABytes,
                "DWG-1001", null, "Initial release", "eng@plaan.local");
        Assertions.assertEquals("Rev A", revA.revision());
        Assertions.assertTrue(revA.latest());
        Assertions.assertTrue(revA.storageKey().startsWith("org-" + orgA.getId() + "/ITEM/" + part.id() + "/"));

        DocumentAttachmentResponse revB = documentService.storeBytes(
                orgA.getId(), DocumentEntityType.ITEM, part.id(),
                "housing-v2.pdf", "application/pdf", revBBytes,
                "DWG-1001", null, "Updated bore tol", "eng@plaan.local");
        Assertions.assertEquals("Rev B", revB.revision());
        Assertions.assertTrue(revB.latest());

        List<DocumentAttachmentResponse> allRevs = documentService.listForEntity(
                orgA.getId(), DocumentEntityType.ITEM, part.id(), false);
        Assertions.assertEquals(2, allRevs.size());
        Assertions.assertEquals(1, allRevs.stream().filter(DocumentAttachmentResponse::latest).count());

        PresignedUrlResponse urlResp = documentService.presignDownload(orgA.getId(), revB.id(), true);
        Assertions.assertTrue(urlResp.url().contains("orgId=" + orgA.getId()));
        String sig = urlResp.url().substring(urlResp.url().indexOf("sig=") + 4);
        long exp = Long.parseLong(urlResp.url().replaceAll(".*exp=([0-9]+).*", "$1"));
        Assertions.assertTrue(objectStorageService.verifyDownloadToken(revB.id(), orgA.getId(), true, exp, sig));
        Assertions.assertFalse(objectStorageService.verifyDownloadToken(revB.id(), orgB.getId(), true, exp, sig));

        // Cross-tenant access blocked
        Assertions.assertThrows(ResourceNotFoundException.class, () ->
                documentService.presignDownload(orgB.getId(), revB.id(), false));
        Assertions.assertThrows(ResourceNotFoundException.class, () ->
                documentService.loadContent(orgB.getId(), revB.id()));

        // Disallowed file types rejected
        Assertions.assertThrows(IllegalArgumentException.class, () ->
                documentService.storeBytes(orgA.getId(), DocumentEntityType.ITEM, part.id(),
                        "malicious.html", "text/html", "<script>alert(1)</script>".getBytes(StandardCharsets.UTF_8),
                        null, null, null, "eng@plaan.local"));
    }

    @Test
    void productionOrderDrawingsAggregatesItemBomRoutingAndMo() {
        Organization org = createOrg("MODRW");
        WarehouseResponse wh = warehouseService.createWarehouse(org.getId(),
                new CreateWarehouseRequest("WH-D", "Shop", "BLR", "Plant", true));
        ItemResponse fg = itemService.createItem(org.getId(),
                new CreateItemRequest("FG-D", "Gear Assembly", null, "FG", null, null, "Nos", null, true));
        ItemResponse raw = itemService.createItem(org.getId(),
                new CreateItemRequest("RM-D", "Blank Gear", null, "RM", null, null, "Nos", null, true));
        BomResponse bom = bomService.createBom(org.getId(), CreateBomRequest.builder()
                .bomCode("BOM-D").productId(fg.id()).outputQuantity(BigDecimal.ONE)
                .items(List.of(new BomItemRequest(raw.id(), BigDecimal.ONE))).saveAndActivate(true).build());
        EquipmentResponse eq = equipmentService.create(org.getId(),
                new CreateEquipmentRequest("EQ-D", "Hobber", "Liebherr", "LC", null, "Bay 2", null, null, null, null));
        WorkCenterResponse wc = workCenterService.create(org.getId(),
                new CreateWorkCenterRequest("WC-D", "Gear Cell", null,
                        new BigDecimal("400"), new BigDecimal("100"), 1, new BigDecimal("8"), new BigDecimal("90"), eq.id()));
        RoutingResponse routing = routingService.create(org.getId(), new CreateRoutingRequest(
                null, fg.id(), null, true, false,
                List.of(new RoutingOperationRequest(1, "Hobbing", wc.id(), new BigDecimal("20"), null, false))));
        ProductionOrderResponse mo = productionOrderService.createProductionOrder(org.getId(),
                CreateProductionOrderRequest.builder()
                        .orderDate(LocalDate.now()).productId(fg.id()).productionQuantity(BigDecimal.ONE)
                        .sourceWarehouseId(wh.id()).finishedGoodsWarehouseId(wh.id()).build());

        byte[] samplePdf = "%PDF-1.4 spec".getBytes(StandardCharsets.UTF_8);
        byte[] sampleStep = "ISO-10303-21;END-ISO-10303-21;".getBytes(StandardCharsets.UTF_8);
        documentService.storeBytes(org.getId(), DocumentEntityType.ITEM, fg.id(), "part.pdf", "application/pdf", samplePdf, null, null, null, "u");
        documentService.storeBytes(org.getId(), DocumentEntityType.BOM, bom.getId(), "assy.step", "application/step", sampleStep, null, null, null, "u");
        documentService.storeBytes(org.getId(), DocumentEntityType.ROUTING, routing.id(), "setup.png", "image/png", new byte[]{1, 2, 3}, null, null, null, "u");
        documentService.storeBytes(org.getId(), DocumentEntityType.PRODUCTION_ORDER, mo.getId(), "traveler-note.pdf", "application/pdf", samplePdf, null, null, null, "u");

        List<DocumentAttachmentResponse> moDrawings = documentService.listProductionOrderDrawings(org.getId(), mo.getId());
        Assertions.assertEquals(4, moDrawings.size());
    }

    @Test
    void purchaseInvoiceWritesToObjectStorageAndBackfillsLegacyBlobs() {
        Organization org = createOrg("PIBLOB");
        SupplierResponse supplier = supplierService.createSupplier(org.getId(),
                new CreateSupplierRequest("SUP-B", "Acme Castings", null, null, null, null, null, true));
        WarehouseResponse wh = warehouseService.createWarehouse(org.getId(),
                new CreateWarehouseRequest("WH-B", "Main", "BLR", "Store", true));
        ItemResponse item = itemService.createItem(org.getId(),
                new CreateItemRequest("ITM-B", "Casting", null, "RM", null, null, "Nos", null, true));

        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(),
                new CreatePurchaseOrderRequest(null, supplier.id(), wh.id(), LocalDate.now(), null, null,
                        PurchaseOrderStatus.ISSUED, List.of(new PurchaseOrderItemRequest(item.id(), BigDecimal.TEN, BigDecimal.TEN))));
        GoodsReceiptResponse draftGrn = goodsReceiptService.createGoodsReceipt(org.getId(),
                new CreateGoodsReceiptRequest(null, po.id(), LocalDate.now(), null, null, GoodsReceiptStatus.DRAFT,
                        List.of(new GoodsReceiptItemRequest(po.items().get(0).id(), item.id(), BigDecimal.TEN))));
        GoodsReceiptResponse grn = goodsReceiptService.postGoodsReceipt(org.getId(), draftGrn.id());

        byte[] rawPdf = "%PDF-1.4 Supplier Bill 99".getBytes(StandardCharsets.UTF_8);
        String b64 = "data:application/pdf;base64," + Base64.getEncoder().encodeToString(rawPdf);
        PurchaseInvoiceResponse pi = purchaseInvoiceService.createPurchaseInvoice(org.getId(),
                new CreatePurchaseInvoiceRequest(
                        null, "SUP-BILL-99", LocalDate.now(), LocalDate.now().plusDays(15),
                        grn.id(), null, "bill99.pdf", "application/pdf", b64,
                        null, PurchaseInvoiceStatus.POSTED,
                        List.of(new PurchaseInvoiceItemRequest(grn.items().get(0).id(), item.id(), BigDecimal.TEN))));

        Assertions.assertTrue(pi.hasAttachment());
        PurchaseInvoice piEntity = purchaseInvoiceRepository.findByIdAndOrganizationId(pi.id(), org.getId()).orElseThrow();
        Assertions.assertNull(piEntity.getAttachmentData(), "PurchaseInvoice must NOT write raw Base64 blobs to PostgreSQL");

        PurchaseInvoiceService.AttachmentData fetched = purchaseInvoiceService.getAttachment(org.getId(), pi.id());
        Assertions.assertArrayEquals(rawPdf, fetched.bytes());

        // Legacy row backfill check (Expense + PurchaseInvoice)
        piEntity.setAttachmentData(b64);
        purchaseInvoiceRepository.save(piEntity);

        ExpenseCategory cat = expenseCategoryRepository.save(ExpenseCategory.builder()
                .organization(org).name("Misc").active(true).sortOrder(1).build());
        expenseRepository.save(Expense.builder()
                .organization(org).expenseNumber("EXP-LEG-1").expenseDate(LocalDate.now())
                .category(cat).description("Legacy").amount(new BigDecimal("100.00"))
                .paymentMethod(PaymentMethod.CASH).attachmentFileName("legacy.pdf")
                .attachmentContentType("application/pdf").attachmentData(b64).build());

        BackfillDocumentsResultResponse backfill = documentService.backfillLegacyAttachments(org.getId());
        Assertions.assertEquals(1, backfill.purchaseInvoicesMigrated());
        Assertions.assertEquals(1, backfill.expensesMigrated());
        Assertions.assertNull(purchaseInvoiceRepository.findByIdAndOrganizationId(pi.id(), org.getId()).orElseThrow().getAttachmentData());
    }

    @Test
    void presignUploadAndConfirmUploadWorkEndToEnd() {
        Organization org = createOrg("PRES");
        ItemResponse part = itemService.createItem(org.getId(), new CreateItemRequest(
                "PRE-01", "CAD Part", null, "FG", null, null, "Nos", null, true));
        byte[] stepData = "ISO-10303-21;HEADER;ENDSEC;".getBytes(StandardCharsets.UTF_8);

        PresignedUrlResponse presigned = documentService.presignUpload(org.getId(),
                new PresignUploadRequest(DocumentEntityType.ITEM, part.id(),
                        "cad-part.step", "application/step", (long) stepData.length, "CAD-01", null, null));

        objectStorageService.putObject(presigned.storageKey(), stepData, "application/step");

        DocumentAttachmentResponse confirmed = documentService.confirmUpload(org.getId(),
                new ConfirmDocumentUploadRequest(DocumentEntityType.ITEM, part.id(),
                        presigned.storageKey(), "cad-part.step", "application/step",
                        (long) stepData.length, "CAD-01", null, "STEP model"),
                "cad-user@plaan.local");

        Assertions.assertEquals("Rev A", confirmed.revision());
        Assertions.assertEquals(ObjectStorageService.sha256Hex(stepData), confirmed.checksumSha256());
        Assertions.assertArrayEquals(stepData, documentService.loadContent(org.getId(), confirmed.id()).bytes());
    }
}
