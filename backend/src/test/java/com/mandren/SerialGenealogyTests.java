package com.mandren;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.repository.OrganizationRepository;
import com.mandren.service.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@SpringBootTest
@Transactional
public class SerialGenealogyTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private ItemService itemService;
    @Autowired private SupplierService supplierService;
    @Autowired private CustomerService customerService;
    @Autowired private WarehouseService warehouseService;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private GoodsReceiptService goodsReceiptService;
    @Autowired private BomService bomService;
    @Autowired private ProductionOrderService productionOrderService;
    @Autowired private MaterialIssueService materialIssueService;
    @Autowired private MaterialConsumptionService materialConsumptionService;
    @Autowired private ProductionReceiptService productionReceiptService;
    @Autowired private SalesOrderService salesOrderService;
    @Autowired private DispatchOrderService dispatchOrderService;
    @Autowired private SerialGenealogyService serialGenealogyService;

    private Organization org;
    private SupplierResponse supplierA;
    private SupplierResponse supplierB;
    private CustomerResponse customer;
    private WarehouseResponse rmWh;
    private WarehouseResponse fgWh;
    private ItemResponse motorSerial;
    private ItemResponse casingLot;
    private ItemResponse assemblySerial;

    @BeforeEach
    public void setup() {
        String uid = UUID.randomUUID().toString().substring(0, 8);
        org = organizationRepository.save(Organization.builder()
                .name("Trace Org " + uid).slug("trace-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());

        supplierA = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                "SUP-MTR", "Apex Motors", null, null, null, null, null, true));
        supplierB = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                "SUP-CAS", "Bharat Alloys", null, null, null, null, null, true));
        customer = customerService.createCustomer(org.getId(), new CreateCustomerRequest(
                "CUS-OEM", "Kisan EV Ltd", null, null, null, null, null, null, true));

        rmWh = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-RM", "Raw Store", "Pune", "Bay 1", true));
        fgWh = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-FG", "FG Store", "Pune", "Bay 2", true));

        motorSerial = itemService.createItem(org.getId(), new CreateItemRequest(
                "ITM-MTR", "BLDC Motor", null, "Components", null, null, "Nos",
                null, null, null, null, null, null, null, null, null, null,
                true, null, ItemTrackingMode.SERIAL));

        casingLot = itemService.createItem(org.getId(), new CreateItemRequest(
                "ITM-CAS", "Aluminum Casing", null, "Components", null, null, "Nos",
                null, null, null, null, null, null, null, null, null, null,
                true, null, ItemTrackingMode.LOT));

        assemblySerial = itemService.createItem(org.getId(), new CreateItemRequest(
                "FG-PUMP", "Smart EV Pump", null, "Finished Goods", null, null, "Nos",
                null, null, null, null, null, null, null, null, null, null,
                true, null, ItemTrackingMode.SERIAL));
    }

    private GoodsReceiptResponse receiveStock(SupplierResponse supplier, ItemResponse item,
                                              BigDecimal qty, String lotCode, List<String> serials) {
        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(),
                new CreatePurchaseOrderRequest(
                        null, supplier.id(), rmWh.id(), LocalDate.now(), null, "PO",
                        PurchaseOrderStatus.ISSUED,
                        List.of(new PurchaseOrderItemRequest(item.id(), qty, new BigDecimal("100.00")))));
        GoodsReceiptResponse draft = goodsReceiptService.createGoodsReceipt(org.getId(),
                new CreateGoodsReceiptRequest(
                        null, po.id(), LocalDate.now(), null, null, GoodsReceiptStatus.DRAFT,
                        List.of(new GoodsReceiptItemRequest(
                                po.items().get(0).id(), item.id(), qty, lotCode, null, serials))));
        return goodsReceiptService.postGoodsReceipt(org.getId(), draft.id());
    }

    @Test
    public void testSerialCountAndDuplicateValidation() {
        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(),
                new CreatePurchaseOrderRequest(
                        null, supplierA.id(), rmWh.id(), LocalDate.now(), null, "PO",
                        PurchaseOrderStatus.ISSUED,
                        List.of(new PurchaseOrderItemRequest(motorSerial.id(), new BigDecimal("2"), BigDecimal.TEN))));

        // Wrong serial count (1 for qty 2) must reject on post
        GoodsReceiptResponse wrongCount = goodsReceiptService.createGoodsReceipt(org.getId(),
                new CreateGoodsReceiptRequest(
                        null, po.id(), LocalDate.now(), null, null, GoodsReceiptStatus.DRAFT,
                        List.of(new GoodsReceiptItemRequest(
                                po.items().get(0).id(), motorSerial.id(), new BigDecimal("2"), null, null,
                                List.of("MTR-001")))));

        Assertions.assertThrows(IllegalArgumentException.class, () ->
                goodsReceiptService.postGoodsReceipt(org.getId(), wrongCount.id()));

        // Valid 2 serials succeeds
        receiveStock(supplierA, motorSerial, new BigDecimal("2"), "LOT-MTR-1", List.of("MTR-001", "MTR-002"));

        // Duplicate serial in org must reject on next GRN post
        PurchaseOrderResponse po2 = purchaseOrderService.createPurchaseOrder(org.getId(),
                new CreatePurchaseOrderRequest(
                        null, supplierA.id(), rmWh.id(), LocalDate.now(), null, "PO2",
                        PurchaseOrderStatus.ISSUED,
                        List.of(new PurchaseOrderItemRequest(motorSerial.id(), BigDecimal.ONE, BigDecimal.TEN))));
        GoodsReceiptResponse dupGrn = goodsReceiptService.createGoodsReceipt(org.getId(),
                new CreateGoodsReceiptRequest(
                        null, po2.id(), LocalDate.now(), null, null, GoodsReceiptStatus.DRAFT,
                        List.of(new GoodsReceiptItemRequest(
                                po2.items().get(0).id(), motorSerial.id(), BigDecimal.ONE, null, null,
                                List.of("MTR-001")))));

        Assertions.assertThrows(IllegalArgumentException.class, () ->
                goodsReceiptService.postGoodsReceipt(org.getId(), dupGrn.id()));
    }

    @Test
    public void testProductionAndDispatchSerialValidation() {
        List<String> mtrSerials = serialGenealogyService.generateSerials(org.getId(), motorSerial.id(), null, 1);
        receiveStock(supplierA, motorSerial, BigDecimal.ONE, "LOT-V1", mtrSerials);
        receiveStock(supplierB, casingLot, new BigDecimal("5"), "LOT-C1", null);

        bomService.createBom(org.getId(), CreateBomRequest.builder()
                .productId(assemblySerial.id())
                .outputQuantity(BigDecimal.ONE)
                .saveAndActivate(true)
                .items(List.of(
                        BomItemRequest.builder().materialId(motorSerial.id()).quantity(BigDecimal.ONE).build(),
                        BomItemRequest.builder().materialId(casingLot.id()).quantity(BigDecimal.ONE).build()))
                .build());

        ProductionOrderResponse mo = productionOrderService.createProductionOrder(org.getId(),
                CreateProductionOrderRequest.builder()
                        .orderDate(LocalDate.now())
                        .productId(assemblySerial.id())
                        .productionQuantity(new BigDecimal("2"))
                        .sourceWarehouseId(rmWh.id())
                        .finishedGoodsWarehouseId(fgWh.id())
                        .build());
        productionOrderService.releaseProductionOrder(org.getId(), mo.getId());
        materialIssueService.createMaterialIssue(org.getId(), CreateMaterialIssueRequest.builder()
                .issueDate(LocalDate.now())
                .productionOrderId(mo.getId())
                .postImmediately(true)
                .items(List.of(
                        new MaterialIssueItemRequest(motorSerial.id(), BigDecimal.ONE, null, mtrSerials),
                        new MaterialIssueItemRequest(casingLot.id(), BigDecimal.ONE, "LOT-C1", null)))
                .build());
        materialConsumptionService.createMaterialConsumption(org.getId(), CreateMaterialConsumptionRequest.builder()
                .consumptionDate(LocalDate.now())
                .productionOrderId(mo.getId())
                .postImmediately(true)
                .items(List.of(
                        MaterialConsumptionItemRequest.builder().materialId(motorSerial.id()).consumedQuantity(BigDecimal.ONE).build(),
                        MaterialConsumptionItemRequest.builder().materialId(casingLot.id()).consumedQuantity(BigDecimal.ONE).build()))
                .build());

        // Wrong FG serial count (1 for qty 2) must reject
        Assertions.assertThrows(IllegalArgumentException.class, () ->
                productionReceiptService.createProductionReceipt(org.getId(),
                        CreateProductionReceiptRequest.builder()
                                .receiptDate(LocalDate.now())
                                .productionOrderId(mo.getId())
                                .receiptQuantity(new BigDecimal("2"))
                                .serialNumbers(List.of("PUMP-VAL-1"))
                                .postImmediately(true)
                                .build()));

        // Unknown serial on Dispatch must reject
        SalesOrderResponse so = salesOrderService.createSalesOrder(org.getId(), new CreateSalesOrderRequest(
                null, customer.id(), fgWh.id(), LocalDate.now(), null, "CUS-VAL",
                null, null, null, SalesOrderStatus.CONFIRMED,
                List.of(new SalesOrderItemRequest(null, assemblySerial.id(), BigDecimal.ONE, new BigDecimal("500")))));
        Assertions.assertThrows(IllegalArgumentException.class, () ->
                dispatchOrderService.createDispatchOrder(org.getId(), new CreateDispatchOrderRequest(
                        null, so.id(), LocalDate.now(), null, null, null, null, null, null,
                        DispatchOrderStatus.POSTED,
                        List.of(new DispatchOrderItemRequest(so.items().get(0).id(), assemblySerial.id(),
                                BigDecimal.ONE, List.of("UNKNOWN-SN"))))));
    }

    @Test
    public void testEndToEndBackwardAndForwardGenealogyTrace() {
        // 1. Auto-generate & receive 2 serialized motors + 10 lot-tracked casings
        List<String> mtrSerials = serialGenealogyService.generateSerials(org.getId(), motorSerial.id(), null, 2);
        Assertions.assertEquals(2, mtrSerials.size());

        GoodsReceiptResponse mtrGrn = receiveStock(
                supplierA, motorSerial, new BigDecimal("2"), "LOT-MTR-A1", mtrSerials);
        GoodsReceiptResponse casGrn = receiveStock(
                supplierB, casingLot, new BigDecimal("10"), "LOT-CAS-B9", null);

        // 2. Active BOM: 1 FG Pump = 1 Motor + 1 Casing
        bomService.createBom(org.getId(), CreateBomRequest.builder()
                .productId(assemblySerial.id())
                .outputQuantity(BigDecimal.ONE)
                .saveAndActivate(true)
                .items(List.of(
                        BomItemRequest.builder().materialId(motorSerial.id()).quantity(BigDecimal.ONE).build(),
                        BomItemRequest.builder().materialId(casingLot.id()).quantity(BigDecimal.ONE).build()
                ))
                .build());

        // 3. Create & release MO for 2 Pumps
        ProductionOrderResponse mo = productionOrderService.createProductionOrder(org.getId(),
                CreateProductionOrderRequest.builder()
                        .orderDate(LocalDate.now())
                        .productId(assemblySerial.id())
                        .productionQuantity(new BigDecimal("2"))
                        .sourceWarehouseId(rmWh.id())
                        .finishedGoodsWarehouseId(fgWh.id())
                        .build());
        productionOrderService.releaseProductionOrder(org.getId(), mo.getId());

        // 4. Issue serialized motor & lotted casing to MO
        MaterialIssueItemRequest mtrIssue = new MaterialIssueItemRequest(
                motorSerial.id(), new BigDecimal("2"), null, mtrSerials);
        MaterialIssueItemRequest casIssue = new MaterialIssueItemRequest(
                casingLot.id(), new BigDecimal("2"), "LOT-CAS-B9", null);
        materialIssueService.createMaterialIssue(org.getId(), CreateMaterialIssueRequest.builder()
                .issueDate(LocalDate.now())
                .productionOrderId(mo.getId())
                .postImmediately(true)
                .items(List.of(mtrIssue, casIssue))
                .build());

        // Consume issued materials so production receipt is allowed
        materialConsumptionService.createMaterialConsumption(org.getId(),
                CreateMaterialConsumptionRequest.builder()
                        .consumptionDate(LocalDate.now())
                        .productionOrderId(mo.getId())
                        .postImmediately(true)
                        .items(List.of(
                                MaterialConsumptionItemRequest.builder()
                                        .materialId(motorSerial.id()).consumedQuantity(new BigDecimal("2")).build(),
                                MaterialConsumptionItemRequest.builder()
                                        .materialId(casingLot.id()).consumedQuantity(new BigDecimal("2")).build()))
                        .build());

        // 5. Production Receipt with 2 FG serials
        productionReceiptService.createProductionReceipt(org.getId(),
                CreateProductionReceiptRequest.builder()
                        .receiptDate(LocalDate.now())
                        .productionOrderId(mo.getId())
                        .receiptQuantity(new BigDecimal("2"))
                        .lotCode("FG-LOT-01")
                        .serialNumbers(List.of("PUMP-001", "PUMP-002"))
                        .postImmediately(true)
                        .build());

        // 6. Sales Order & Dispatch PUMP-001 to Customer
        SalesOrderResponse so = salesOrderService.createSalesOrder(org.getId(), new CreateSalesOrderRequest(
                null, customer.id(), fgWh.id(), LocalDate.now(), null, "CUS-PO-1",
                null, null, null, SalesOrderStatus.CONFIRMED,
                List.of(new SalesOrderItemRequest(null, assemblySerial.id(), new BigDecimal("2"), new BigDecimal("500")))));

        DispatchOrderResponse dispatch = dispatchOrderService.createDispatchOrder(org.getId(),
                new CreateDispatchOrderRequest(
                        null, so.id(), LocalDate.now(), null, "BlueDart", null, null, null, null,
                        DispatchOrderStatus.POSTED,
                        List.of(new DispatchOrderItemRequest(so.items().get(0).id(), assemblySerial.id(),
                                BigDecimal.ONE, List.of("PUMP-001")))));

        // 7. Verify Backward Trace from FG serial PUMP-001
        BackwardTraceResponse back = serialGenealogyService.backwardTrace(org.getId(), "PUMP-001", null);
        Assertions.assertEquals("PUMP-001", back.finishedGoodSerial().serialNumber());
        Assertions.assertEquals(StockSerialStatus.DISPATCHED, back.finishedGoodSerial().status());
        Assertions.assertEquals(mo.getOrderNumber(), back.sourceMoNumber());
        Assertions.assertEquals(customer.name(), back.customerName());
        Assertions.assertEquals(dispatch.dispatchNumber(), back.dispatchNumber());
        Assertions.assertFalse(back.components().isEmpty());
        Assertions.assertTrue(back.components().stream()
                .anyMatch(c -> c.supplierName().equals(supplierA.name())
                        && c.sourceGrnNumber().equals(mtrGrn.grnNumber())
                        && mtrSerials.contains(c.componentSerialNumber())));
        Assertions.assertTrue(back.components().stream()
                .anyMatch(c -> c.supplierName().equals(supplierB.name())
                        && c.sourceGrnNumber().equals(casGrn.grnNumber())
                        && "LOT-CAS-B9".equals(c.componentLotCode())));

        // 8. Verify Forward Recall from Supplier Lot LOT-CAS-B9
        ForwardTraceResponse recall = serialGenealogyService.forwardTrace(org.getId(), "LOT-CAS-B9", null);
        Assertions.assertEquals(1, recall.originReceipts().size());
        Assertions.assertEquals(casGrn.grnNumber(), recall.originReceipts().get(0).grnNumber());
        Assertions.assertEquals(1, recall.productionOrders().size());
        Assertions.assertEquals(mo.getOrderNumber(), recall.productionOrders().get(0).orderNumber());
        Assertions.assertEquals(2, recall.finishedGoodSerials().size());
        Assertions.assertEquals(1, recall.dispatches().size());
        Assertions.assertEquals(customer.name(), recall.dispatches().get(0).customerName());
        Assertions.assertTrue(recall.dispatches().get(0).serialNumbers().contains("PUMP-001"));

        // Verify remaining PUMP-002 is still IN_STOCK
        List<StockSerialResponse> inStock = serialGenealogyService.listSerials(
                org.getId(), assemblySerial.id(), fgWh.id(), StockSerialStatus.IN_STOCK);
        Assertions.assertEquals(1, inStock.size());
        Assertions.assertEquals("PUMP-002", inStock.get(0).serialNumber());
    }
}
