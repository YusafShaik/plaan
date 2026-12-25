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
import com.mandren.repository.StockMovementRepository;
import com.mandren.service.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@SpringBootTest
@Transactional
public class WarehouseBinAndCycleCountTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private ItemService itemService;
    @Autowired private SupplierService supplierService;
    @Autowired private WarehouseService warehouseService;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private GoodsReceiptService goodsReceiptService;
    @Autowired private StockTransferService stockTransferService;
    @Autowired private WarehouseBinService warehouseBinService;
    @Autowired private CycleCountService cycleCountService;
    @Autowired private InventoryValuationService inventoryValuationService;
    @Autowired private StockMovementRepository stockMovementRepository;

    private Organization org;
    private SupplierResponse supplier;
    private WarehouseResponse whMain;
    private WarehouseResponse whOther;
    private ItemResponse highValItem;
    private ItemResponse lowValItem;

    @BeforeEach
    public void setup() {
        String uid = UUID.randomUUID().toString().substring(0, 8);
        org = organizationRepository.save(Organization.builder()
                .name("Bin Org " + uid).slug("bin-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());

        supplier = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                "SUP-BIN", "Steel Works", null, null, null, null, null, true));
        whMain = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-MAIN", "Main Store", "Chennai", "Main", true));
        whOther = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-AUX", "Aux Store", "Chennai", "Aux", true));

        highValItem = itemService.createItem(org.getId(), new CreateItemRequest(
                "ITM-HV", "Servo Drive", null, "Electronics", null, null, "Nos", null, true));
        lowValItem = itemService.createItem(org.getId(), new CreateItemRequest(
                "ITM-LV", "Hex Washer", null, "Hardware", null, null, "Nos", null, true));
    }

    private void receiveToBin(ItemResponse item, BigDecimal qty, BigDecimal unitPrice, Long binId) {
        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(),
                new CreatePurchaseOrderRequest(
                        null, supplier.id(), whMain.id(), LocalDate.now(), null, "PO",
                        PurchaseOrderStatus.ISSUED,
                        List.of(new PurchaseOrderItemRequest(item.id(), qty, unitPrice))));
        GoodsReceiptResponse grn = goodsReceiptService.createGoodsReceipt(org.getId(),
                new CreateGoodsReceiptRequest(
                        null, po.id(), LocalDate.now(), null, null, GoodsReceiptStatus.DRAFT,
                        List.of(new GoodsReceiptItemRequest(
                                po.items().get(0).id(), item.id(), qty, null, null, null, binId))));
        goodsReceiptService.postGoodsReceipt(org.getId(), grn.id());
    }

    @Test
    public void testWarehouseBinsCrudAndBinToBinTransfer() {
        WarehouseBinResponse binA1 = warehouseBinService.createBin(org.getId(), new WarehouseBinRequest(
                whMain.id(), "Z-A", "R-01", "A1-01", "High bay shelf", true));
        WarehouseBinResponse binA2 = warehouseBinService.createBin(org.getId(), new WarehouseBinRequest(
                whMain.id(), "Z-A", "R-02", "A2-01", "Staging shelf", true));
        Assertions.assertEquals("Z-A / R-01 / A1-01", binA1.fullLocationCode());

        // Duplicate bin code in same warehouse must fail
        Assertions.assertThrows(IllegalArgumentException.class, () ->
                warehouseBinService.createBin(org.getId(), new WarehouseBinRequest(
                        whMain.id(), "Z-A", "R-03", "a1-01", null, true)));

        // Bin from whMain used for whOther must fail
        WarehouseBinResponse otherBin = warehouseBinService.createBin(org.getId(), new WarehouseBinRequest(
                whOther.id(), "Z-B", "R-01", "B1-01", null, true));
        Assertions.assertThrows(IllegalArgumentException.class, () ->
                warehouseBinService.resolveBin(org.getId(), whMain.id(), otherBin.id()));

        // Receive 10 units into binA1
        receiveToBin(highValItem, new BigDecimal("10"), new BigDecimal("500"), binA1.id());

        List<BinStockBalanceResponse> balances = warehouseBinService.getBinBalances(org.getId(), whMain.id(), null, null);
        Assertions.assertEquals(1, balances.size());
        Assertions.assertEquals(0, new BigDecimal("10").compareTo(balances.get(0).quantityOnHand()));

        // Same-warehouse bin-to-bin transfer: move 4 units from binA1 -> binA2
        stockTransferService.createStockTransfer(org.getId(), CreateStockTransferRequest.builder()
                .transferDate(LocalDate.now())
                .fromWarehouseId(whMain.id())
                .toWarehouseId(whMain.id())
                .postImmediately(true)
                .items(List.of(new StockTransferItemRequest(
                        highValItem.id(), new BigDecimal("4"), binA1.id(), binA2.id())))
                .build());

        BigDecimal bal1 = stockMovementRepository.getCurrentStockForItemWarehouseAndBin(
                org.getId(), highValItem.id(), whMain.id(), binA1.id());
        BigDecimal bal2 = stockMovementRepository.getCurrentStockForItemWarehouseAndBin(
                org.getId(), highValItem.id(), whMain.id(), binA2.id());
        Assertions.assertEquals(0, new BigDecimal("6").compareTo(bal1));
        Assertions.assertEquals(0, new BigDecimal("4").compareTo(bal2));
    }

    @Test
    public void testAbcCycleCountVarianceAndAutoAdjustment() {
        WarehouseBinResponse binA = warehouseBinService.createBin(org.getId(), new WarehouseBinRequest(
                whMain.id(), "FAST", "R-1", "F1", "Fast movers", true));

        // High value Class A: 10 * 1000 = 10,000; Low value Class C: 100 * 1 = 100
        receiveToBin(highValItem, new BigDecimal("10"), new BigDecimal("1000"), binA.id());
        receiveToBin(lowValItem, new BigDecimal("100"), new BigDecimal("1"), binA.id());

        List<AbcClassificationRowResponse> abc = cycleCountService.getAbcClassification(org.getId(), whMain.id());
        Assertions.assertEquals(2, abc.size());
        Assertions.assertEquals("A", abc.stream().filter(r -> r.itemId().equals(highValItem.id()))
                .findFirst().orElseThrow().abcClass());

        // Generate cycle count filtered strictly to ABC Class 'A'
        CycleCountResponse cc = cycleCountService.generateCycleCount(org.getId(), new GenerateCycleCountRequest(
                whMain.id(), null, "A", null, LocalDate.now(), "Monthly A-class count"));
        Assertions.assertEquals(CycleCountStatus.DRAFT, cc.status());
        Assertions.assertEquals(1, cc.totalLines());
        Assertions.assertEquals(highValItem.id(), cc.items().get(0).itemId());
        Assertions.assertEquals(0, new BigDecimal("10").compareTo(cc.items().get(0).systemQty()));

        // Counted = 8 -> variance = -2 (-2000 value)
        CycleCountResponse saved = cycleCountService.saveCounts(org.getId(), cc.id(),
                new UpdateCycleCountItemsRequest(
                        List.of(new UpdateCycleCountItemsRequest.ItemCountEntry(
                                cc.items().get(0).id(), new BigDecimal("8"), "2 missing")),
                        "Verified by supervisor"));
        Assertions.assertEquals(CycleCountStatus.IN_PROGRESS, saved.status());
        Assertions.assertEquals(0, new BigDecimal("-2").compareTo(saved.items().get(0).varianceQty()));

        CycleCountResponse pending = cycleCountService.submitForApproval(org.getId(), cc.id());
        Assertions.assertEquals(CycleCountStatus.PENDING_APPROVAL, pending.status());

        CycleCountResponse posted = cycleCountService.approveAndPost(org.getId(), cc.id(), "manager@plaan.local");
        Assertions.assertEquals(CycleCountStatus.POSTED, posted.status());
        Assertions.assertNotNull(posted.postedAdjustmentNumber());

        // Perpetual stock in binA and warehouse must now equal 8, and total valuation reduced by 2000 (from 10100 -> 8100)
        BigDecimal afterBinQty = stockMovementRepository.getCurrentStockForItemWarehouseAndBin(
                org.getId(), highValItem.id(), whMain.id(), binA.id());
        Assertions.assertEquals(0, new BigDecimal("8").compareTo(afterBinQty));

        InventoryValuationReportResponse val = inventoryValuationService.getValuationReport(org.getId(), whMain.id(), null, null);
        Assertions.assertEquals(0, new BigDecimal("8100.00").compareTo(val.totalValuation()));
    }
}
