package si.plaan;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;
import si.plaan.dto.request.CreateGoodsReceiptRequest;
import si.plaan.dto.request.CreateInspectionTemplateRequest;
import si.plaan.dto.request.CreateItemRequest;
import si.plaan.dto.request.CreateOpeningStockRequest;
import si.plaan.dto.request.CreatePurchaseOrderRequest;
import si.plaan.dto.request.CreateSubcontractOrderRequest;
import si.plaan.dto.request.CreateSupplierRequest;
import si.plaan.dto.request.CreateWarehouseRequest;
import si.plaan.dto.request.GoodsReceiptItemRequest;
import si.plaan.dto.request.IncomingInspectionParameterResultRequest;
import si.plaan.dto.request.InspectionTemplateParameterRequest;
import si.plaan.dto.request.OpeningStockItemRequest;
import si.plaan.dto.request.PurchaseOrderItemRequest;
import si.plaan.dto.request.SubcontractLineRequest;
import si.plaan.dto.request.UpdateIncomingInspectionRequest;
import si.plaan.dto.response.GoodsReceiptResponse;
import si.plaan.dto.response.IncomingInspectionResponse;
import si.plaan.dto.response.ItemResponse;
import si.plaan.dto.response.PurchaseOrderResponse;
import si.plaan.dto.response.SubcontractOrderResponse;
import si.plaan.entity.GoodsReceiptStatus;
import si.plaan.entity.InspectionParameterResult;
import si.plaan.entity.InspectionType;
import si.plaan.entity.Item;
import si.plaan.entity.Organization;
import si.plaan.entity.OrganizationConfig;
import si.plaan.entity.PurchaseOrderStatus;
import si.plaan.entity.StockMovement;
import si.plaan.entity.SubcontractOrder;
import si.plaan.entity.SubcontractOrderMaterial;
import si.plaan.entity.SubcontractOrderStatus;
import si.plaan.entity.Warehouse;
import si.plaan.repository.ItemRepository;
import si.plaan.repository.OrganizationConfigRepository;
import si.plaan.repository.OrganizationRepository;
import si.plaan.repository.StockLockRepository;
import si.plaan.repository.StockMovementRepository;
import si.plaan.repository.SubcontractOrderRepository;
import si.plaan.repository.SupplierRepository;
import si.plaan.repository.WarehouseRepository;
import si.plaan.service.GoodsReceiptService;
import si.plaan.service.IncomingInspectionService;
import si.plaan.service.InventoryValuationService;
import si.plaan.service.ItemService;
import si.plaan.service.OpeningStockService;
import si.plaan.service.PurchaseOrderService;
import si.plaan.service.StockAvailabilityService;
import si.plaan.service.StockLockService;
import si.plaan.service.SubcontractOrderService;
import si.plaan.service.SupplierService;
import si.plaan.service.WarehouseService;
import si.plaan.service.impl.SubcontractOrderServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class SubcontractOrderServiceTests {

    @Autowired private SubcontractOrderService subcontractOrderService;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository organizationConfigRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private SupplierService supplierService;
    @Autowired private ItemService itemService;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private GoodsReceiptService goodsReceiptService;
    @Autowired private IncomingInspectionService incomingInspectionService;
    @Autowired private si.plaan.service.InspectionTemplateService inspectionTemplateService;
    @Autowired private OpeningStockService openingStockService;
    @Autowired private StockLockRepository stockLockRepository;
    @Autowired private StockMovementRepository stockMovementRepository;

    @Test
    void issueAcquiresStockLockBeforeAvailabilityCheckAndDeduction() {
        SubcontractOrderRepository orderRepo = mock(SubcontractOrderRepository.class);
        OrganizationRepository orgRepo = mock(OrganizationRepository.class);
        SupplierRepository supplierRepo = mock(SupplierRepository.class);
        WarehouseRepository warehouseRepo = mock(WarehouseRepository.class);
        ItemRepository itemRepo = mock(ItemRepository.class);
        StockMovementRepository movementRepo = mock(StockMovementRepository.class);
        StockAvailabilityService availabilityService = mock(StockAvailabilityService.class);
        StockLockService lockService = mock(StockLockService.class);
        InventoryValuationService valuationService = mock(InventoryValuationService.class);

        SubcontractOrderServiceImpl service = new SubcontractOrderServiceImpl(
                orderRepo, orgRepo, supplierRepo, warehouseRepo, itemRepo,
                movementRepo, availabilityService, lockService, valuationService
        );

        Organization org = Organization.builder().name("Lock Org").slug("lock-org").build();
        org.setId(1L);
        Warehouse issueWh = Warehouse.builder().organization(org).name("Raw").warehouseCode("WH-1").build();
        issueWh.setId(2L);
        Warehouse recvWh = Warehouse.builder().organization(org).name("FG").warehouseCode("WH-2").build();
        recvWh.setId(3L);
        Item raw = Item.builder().organization(org).itemCode("RAW-1").name("Raw Rod").unitOfMeasure("KG").build();
        raw.setId(10L);

        si.plaan.entity.Supplier sup = si.plaan.entity.Supplier.builder()
                .organization(org).name("Vendor").supplierCode("SUP-1").build();
        sup.setId(5L);

        SubcontractOrder order = SubcontractOrder.builder()
                .organization(org)
                .jobNumber("SC-001")
                .supplier(sup)
                .issueWarehouse(issueWh)
                .receiveWarehouse(recvWh)
                .jobDate(LocalDate.now())
                .status(SubcontractOrderStatus.DRAFT)
                .build();
        order.setId(99L);
        order.addMaterial(SubcontractOrderMaterial.builder()
                .item(raw).quantity(new BigDecimal("15.000")).unitOfMeasure("KG").build());

        when(orderRepo.findByIdAndOrganizationId(99L, 1L)).thenReturn(Optional.of(order));
        when(availabilityService.getAvailable(1L, 10L, 2L)).thenReturn(new BigDecimal("20.000"));
        when(valuationService.recordOutbound(any(StockMovement.class))).thenAnswer(inv -> movementRepo.save(inv.getArgument(0)));
        when(orderRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        SubcontractOrderResponse res = service.issue(1L, 99L);
        Assertions.assertEquals(SubcontractOrderStatus.ISSUED, res.status());

        InOrder inOrder = Mockito.inOrder(lockService, availabilityService, movementRepo);
        inOrder.verify(lockService).lockItemWarehouse(org, raw, issueWh);
        inOrder.verify(availabilityService).getAvailable(1L, 10L, 2L);
        inOrder.verify(movementRepo).save(any(StockMovement.class));
    }

    @Test
    void issueRejectsPendingOrRejectedQcStockAndAcquiresStockLockOnceCleared() {
        String suffix = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("Subcontract QC Org " + suffix)
                .slug("sc-qc-" + suffix)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());

        organizationConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(java.util.Set.of("QUALITY", "PROCUREMENT", "INVENTORY", "MANUFACTURING"))
                .flowPolicies(OrganizationConfig.FlowPolicies.builder().incomingQcRequired(true).build())
                .build());

        var wh = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                null, "Raw Store", "RAW", null, true));
        var sup = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                null, "Plating Vendor", null, null, null, null, null, true));
        ItemResponse raw = itemService.createItem(org.getId(), new CreateItemRequest(
                "RAW-SC-01", "Steel Bracket", null, "Raw Material", null, "RAW-", "NOS", null, true));
        ItemResponse plated = itemService.createItem(org.getId(), new CreateItemRequest(
                "FIN-SC-01", "Plated Bracket", null, "Finished Goods", null, "FIN-", "NOS", null, true));

        inspectionTemplateService.create(org.getId(), new CreateInspectionTemplateRequest(
                null, "Raw Bracket IQC", raw.id(), InspectionType.INCOMING, null, true,
                List.of(new InspectionTemplateParameterRequest("Surface", "No rust"))
        ));

        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(),
                new CreatePurchaseOrderRequest(
                        null, sup.id(), wh.id(), LocalDate.now(), null, null,
                        PurchaseOrderStatus.ISSUED,
                        List.of(new PurchaseOrderItemRequest(raw.id(), new BigDecimal("50"), new BigDecimal("10")))
                ));
        GoodsReceiptResponse grn = goodsReceiptService.createGoodsReceipt(org.getId(),
                new CreateGoodsReceiptRequest(
                        null, po.id(), LocalDate.now(), null, null, GoodsReceiptStatus.POSTED,
                        List.of(new GoodsReceiptItemRequest(po.items().get(0).id(), raw.id(), new BigDecimal("50"), null, null))
                ));

        SubcontractOrderResponse job = subcontractOrderService.create(org.getId(),
                new CreateSubcontractOrderRequest(
                        null, sup.id(), wh.id(), wh.id(), LocalDate.now(), null, null,
                        List.of(new SubcontractLineRequest(raw.id(), new BigDecimal("30"))),
                        List.of(new SubcontractLineRequest(plated.id(), new BigDecimal("30")))
                ));

        // 50 units on hand are all pending incoming inspection -> available is 0 -> must reject
        IllegalArgumentException pendingErr = Assertions.assertThrows(IllegalArgumentException.class,
                () -> subcontractOrderService.issue(org.getId(), job.id()));
        Assertions.assertTrue(pendingErr.getMessage().contains("QC"));

        // Inspect 20 accepted and 30 rejected -> available is 20 -> issuing 30 still fails
        List<IncomingInspectionResponse> inspections = incomingInspectionService
                .getInspections(org.getId(), grn.grnNumber(), null, PageRequest.of(0, 10))
                .content();
        Assertions.assertFalse(inspections.isEmpty());
        incomingInspectionService.complete(
                org.getId(), inspections.get(0).id(), null,
                new UpdateIncomingInspectionRequest(
                        LocalDate.now(),
                        new BigDecimal("20"),
                        "30 units pitted",
                        true,
                        List.of(new IncomingInspectionParameterResultRequest(
                                inspections.get(0).parameters().get(0).id(), InspectionParameterResult.PASS))
                ));

        IllegalArgumentException rejectedErr = Assertions.assertThrows(IllegalArgumentException.class,
                () -> subcontractOrderService.issue(org.getId(), job.id()));
        Assertions.assertTrue(rejectedErr.getMessage().contains("available 20"));

        // Receive and pass a second lot of 20 clean units -> available becomes 40 -> issue succeeds & creates StockLock
        PurchaseOrderResponse po2 = purchaseOrderService.createPurchaseOrder(org.getId(),
                new CreatePurchaseOrderRequest(
                        null, sup.id(), wh.id(), LocalDate.now(), null, null,
                        PurchaseOrderStatus.ISSUED,
                        List.of(new PurchaseOrderItemRequest(raw.id(), new BigDecimal("20"), new BigDecimal("10")))
                ));
        GoodsReceiptResponse grn2 = goodsReceiptService.createGoodsReceipt(org.getId(),
                new CreateGoodsReceiptRequest(
                        null, po2.id(), LocalDate.now(), null, null, GoodsReceiptStatus.POSTED,
                        List.of(new GoodsReceiptItemRequest(po2.items().get(0).id(), raw.id(), new BigDecimal("20"), null, null))
                ));
        IncomingInspectionResponse iqc2 = incomingInspectionService
                .getInspections(org.getId(), grn2.grnNumber(), null, PageRequest.of(0, 10))
                .content()
                .get(0);
        incomingInspectionService.complete(
                org.getId(), iqc2.id(), null,
                new UpdateIncomingInspectionRequest(
                        LocalDate.now(),
                        new BigDecimal("20"),
                        "Clean lot",
                        true,
                        List.of(new IncomingInspectionParameterResultRequest(
                                iqc2.parameters().get(0).id(), InspectionParameterResult.PASS))
                ));
        SubcontractOrderResponse issued = subcontractOrderService.issue(org.getId(), job.id());
        Assertions.assertEquals(SubcontractOrderStatus.ISSUED, issued.status());
        Assertions.assertTrue(stockLockRepository.findForUpdate(org.getId(), raw.id(), wh.id()).isPresent());

        // Second job trying to issue another 20 when only 10 available remains cannot drive stock negative
        SubcontractOrderResponse secondJob = subcontractOrderService.create(org.getId(),
                new CreateSubcontractOrderRequest(
                        null, sup.id(), wh.id(), wh.id(), LocalDate.now(), null, null,
                        List.of(new SubcontractLineRequest(raw.id(), new BigDecimal("20"))),
                        List.of(new SubcontractLineRequest(plated.id(), new BigDecimal("20")))
                ));
        Assertions.assertThrows(IllegalArgumentException.class,
                () -> subcontractOrderService.issue(org.getId(), secondJob.id()));
        BigDecimal currentOnHand = stockMovementRepository.getCurrentStockForItemAndWarehouse(org.getId(), raw.id(), wh.id());
        Assertions.assertTrue(currentOnHand.compareTo(BigDecimal.ZERO) >= 0);
    }
}
