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
import com.mandren.repository.StockValuationLayerRepository;
import com.mandren.service.*;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@SpringBootTest
@Transactional
class InventoryValuationAndCogsTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private ItemService itemService;
    @Autowired private SupplierService supplierService;
    @Autowired private CustomerService customerService;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private GoodsReceiptService goodsReceiptService;
    @Autowired private OpeningStockService openingStockService;
    @Autowired private SalesOrderService salesOrderService;
    @Autowired private DispatchOrderService dispatchOrderService;
    @Autowired private StockAdjustmentService stockAdjustmentService;
    @Autowired private InventoryService inventoryService;
    @Autowired private InventoryValuationService inventoryValuationService;
    @Autowired private StockValuationLayerRepository layerRepository;

    private Organization org;
    private WarehouseResponse warehouse;
    private ItemResponse item;
    private SupplierResponse supplier;
    private CustomerResponse customer;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 6);
        org = organizationRepository.save(Organization.builder()
                .name("Valuation Org " + suffix)
                .slug("val-org-" + suffix)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .valuationMethod(ValuationMethod.FIFO)
                .active(true)
                .build());

        warehouse = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-VAL-" + suffix, "Valuation Store", "Bengaluru", "Main store", true
        ));
        item = itemService.createItem(org.getId(), new CreateItemRequest(
                "ITM-VAL-" + suffix, "Precision Bearing", null, "Raw Material", null, null, "Nos", "SKF", true
        ));
        supplier = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                null, "Bearing Supplier", null, null, null, null, null, true
        ));
        customer = customerService.createCustomer(org.getId(), new CreateCustomerRequest(
                null, "Bearing Buyer", null, null, null, null, null, null, true
        ));
    }

    private void receiveGrn(BigDecimal qty, BigDecimal unitPrice) {
        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(), new CreatePurchaseOrderRequest(
                null, supplier.id(), warehouse.id(), LocalDate.now(), null, "PO batch", PurchaseOrderStatus.DRAFT,
                List.of(new PurchaseOrderItemRequest(item.id(), qty, unitPrice))
        ));
        purchaseOrderService.updateStatus(org.getId(), po.id(), PurchaseOrderStatus.ISSUED);
        GoodsReceiptResponse gr = goodsReceiptService.createGoodsReceipt(org.getId(), new CreateGoodsReceiptRequest(
                null, po.id(), LocalDate.now(), null, "GRN batch", GoodsReceiptStatus.DRAFT,
                List.of(new GoodsReceiptItemRequest(po.items().get(0).id(), item.id(), qty))
        ));
        goodsReceiptService.postGoodsReceipt(org.getId(), gr.id());
    }

    @Test
    void fifoConsumesOldestLayersFirstAndBuildsAccurateValuationReportAndPdf() {
        receiveGrn(new BigDecimal("10.000"), new BigDecimal("100.00"));
        receiveGrn(new BigDecimal("10.000"), new BigDecimal("120.00"));

        InventoryValuationReportResponse beforeDispatch = inventoryValuationService.getValuationReport(org.getId(), null, null, null);
        Assertions.assertEquals(ValuationMethod.FIFO, beforeDispatch.organizationValuationMethod());
        Assertions.assertEquals(0, new BigDecimal("20.000").compareTo(beforeDispatch.totalQuantity()));
        Assertions.assertEquals(0, new BigDecimal("2200.00").compareTo(beforeDispatch.totalValuation()));

        SalesOrderResponse so = salesOrderService.createSalesOrder(org.getId(), new CreateSalesOrderRequest(
                null, customer.id(), warehouse.id(), LocalDate.now(), LocalDate.now().plusDays(3),
                "SO-VAL", null, null, null, SalesOrderStatus.DRAFT,
                List.of(new SalesOrderItemRequest(null, item.id(), new BigDecimal("15.000"), new BigDecimal("200.00")))
        ));
        so = salesOrderService.confirmSalesOrder(org.getId(), so.id());
        Long soItemId = so.items().get(0).id();

        dispatchOrderService.createDispatchOrder(org.getId(), new CreateDispatchOrderRequest(
                null, so.id(), LocalDate.now(), "Buyer Address", "BlueDart", "KA01", "LR1", null, "FIFO issue",
                DispatchOrderStatus.POSTED,
                List.of(new DispatchOrderItemRequest(soItemId, item.id(), new BigDecimal("15.000")))
        ));

        StockLedgerResponse ledger = inventoryService.getStockLedger(org.getId(), item.id(), warehouse.id());
        StockLedgerEntryResponse dispatchEntry = ledger.movements().stream()
                .filter(e -> e.quantityOut() != null && e.quantityOut().compareTo(BigDecimal.ZERO) > 0)
                .findFirst()
                .orElseThrow();
        // COGS = 10 * 100 + 5 * 120 = 1600.00
        Assertions.assertEquals(0, new BigDecimal("1600.00").compareTo(dispatchEntry.totalValue()));

        InventoryValuationReportResponse afterDispatch = inventoryValuationService.getValuationReport(org.getId(), warehouse.id(), null, null);
        Assertions.assertEquals(1, afterDispatch.items().size());
        InventoryValuationRowResponse row = afterDispatch.items().get(0);
        Assertions.assertEquals(0, new BigDecimal("5.000").compareTo(row.quantityOnHand()));
        Assertions.assertEquals(0, new BigDecimal("120.0000").compareTo(row.weightedUnitCost()));
        Assertions.assertEquals(0, new BigDecimal("600.00").compareTo(row.totalValue()));

        byte[] pdf = inventoryValuationService.generateValuationReportPdf(org.getId(), warehouse.id(), null, null);
        Assertions.assertTrue(pdf.length > 200);
        Assertions.assertTrue(new String(pdf, 0, 5, StandardCharsets.US_ASCII).startsWith("%PDF-"));
    }

    @Test
    void weightedAverageConsolidatesOpenLayersAndUpdatesStockLedgerAndAdjustments() {
        inventoryValuationService.updateOrganizationValuationMethod(org.getId(), ValuationMethod.WEIGHTED_AVG);

        openingStockService.createOpeningStock(org.getId(), CreateOpeningStockRequest.builder()
                .warehouseId(warehouse.id())
                .openingDate(LocalDate.now())
                .postImmediately(true)
                .items(List.of(new OpeningStockItemRequest(
                        item.id(), new BigDecimal("10.000"), null, null, new BigDecimal("100.0000"))))
                .build());

        receiveGrn(new BigDecimal("10.000"), new BigDecimal("120.00"));

        // Issue 15 out via stock adjustment (system 20 -> physical 5) at pooled avg = 110.0000
        stockAdjustmentService.createStockAdjustment(org.getId(), CreateStockAdjustmentRequest.builder()
                .warehouseId(warehouse.id())
                .adjustmentDate(LocalDate.now())
                .reason("Audit consumption")
                .postImmediately(true)
                .items(List.of(StockAdjustmentItemRequest.builder()
                        .itemId(item.id())
                        .physicalQuantity(new BigDecimal("5.000"))
                        .build()))
                .build());

        StockLedgerResponse midLedger = inventoryService.getStockLedger(org.getId(), item.id(), warehouse.id());
        StockLedgerEntryResponse adjOut = midLedger.movements().stream()
                .filter(e -> e.quantityOut() != null && e.quantityOut().compareTo(BigDecimal.ZERO) > 0)
                .findFirst()
                .orElseThrow();
        Assertions.assertEquals(0, new BigDecimal("110.0000").compareTo(adjOut.unitCost()));
        Assertions.assertEquals(0, new BigDecimal("1650.00").compareTo(adjOut.totalValue()));

        InventoryValuationReportResponse afterOut = inventoryValuationService.getValuationReport(org.getId(), null, null, "Bearing");
        Assertions.assertEquals(ValuationMethod.WEIGHTED_AVG, afterOut.organizationValuationMethod());
        Assertions.assertEquals(0, new BigDecimal("5.000").compareTo(afterOut.totalQuantity()));
        Assertions.assertEquals(0, new BigDecimal("550.00").compareTo(afterOut.totalValuation()));

        // Verify consolidated open layers equal openValue - COGS = 550.00
        List<StockValuationLayer> openLayers = layerRepository.findOpenLayersFifo(org.getId(), item.id(), warehouse.id());
        BigDecimal layerValueSum = openLayers.stream()
                .map(l -> l.getRemainingQty().multiply(l.getUnitCost()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        Assertions.assertEquals(0, new BigDecimal("550.00").compareTo(layerValueSum.setScale(2)));

        // Positive stock adjustment (+2 units) picks up current weighted unit cost (110.0000)
        stockAdjustmentService.createStockAdjustment(org.getId(), CreateStockAdjustmentRequest.builder()
                .warehouseId(warehouse.id())
                .adjustmentDate(LocalDate.now())
                .reason("Found stock")
                .postImmediately(true)
                .items(List.of(StockAdjustmentItemRequest.builder()
                        .itemId(item.id())
                        .physicalQuantity(new BigDecimal("7.000"))
                        .build()))
                .build());

        StockLedgerResponse ledger = inventoryService.getStockLedger(org.getId(), item.id(), warehouse.id());
        Assertions.assertEquals(4, ledger.movements().size());
        Assertions.assertTrue(ledger.movements().stream().allMatch(e -> e.unitCost() != null && e.totalValue() != null));
    }
}
