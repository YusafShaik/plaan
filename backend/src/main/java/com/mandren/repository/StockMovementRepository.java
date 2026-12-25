package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.dto.response.BinStockBalanceResponse;
import com.mandren.dto.response.StockOverviewItemResponse;
import com.mandren.entity.StockMovement;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

@Repository
public interface StockMovementRepository extends JpaRepository<StockMovement, Long>, JpaSpecificationExecutor<StockMovement> {

    List<StockMovement> findByPurchaseOrderIdOrderByCreatedAtDesc(Long purchaseOrderId);

    List<StockMovement> findByGoodsReceiptIdOrderByCreatedAtDesc(Long goodsReceiptId);

    List<StockMovement> findByOpeningStockIdOrderByCreatedAtDesc(Long openingStockId);

    List<StockMovement> findByStockTransferIdOrderByCreatedAtDesc(Long stockTransferId);

    List<StockMovement> findByStockAdjustmentIdOrderByCreatedAtDesc(Long stockAdjustmentId);

    List<StockMovement> findByMaterialIssueIdOrderByCreatedAtDesc(Long materialIssueId);

    List<StockMovement> findByMaterialReturnIdOrderByCreatedAtDesc(Long materialReturnId);

    List<StockMovement> findByProductionReceiptIdOrderByCreatedAtDesc(Long productionReceiptId);

    List<StockMovement> findByDispatchOrderIdOrderByCreatedAtDesc(Long dispatchOrderId);

    List<StockMovement> findByProductionOrderIdOrderByIdAsc(Long productionOrderId);

    Optional<StockMovement> findFirstByOrganizationIdAndItemIdAndLotCodeIgnoreCaseAndGoodsReceiptIsNotNullOrderByIdDesc(
            Long organizationId, Long itemId, String lotCode);

    List<StockMovement> findByOrganizationIdAndLotCodeIgnoreCaseAndGoodsReceiptIsNotNullOrderByIdAsc(
            Long organizationId, String lotCode);

    Optional<StockMovement> findFirstByOrganizationIdAndItemIdAndWarehouseIdAndLotCodeIgnoreCaseAndExpiryDateIsNotNullOrderByIdDesc(
            Long organizationId, Long itemId, Long warehouseId, String lotCode);

    @Query("SELECT new com.mandren.dto.response.StockOverviewItemResponse(" +
           "sm.item.id, sm.item.itemCode, sm.item.name, " +
           "sm.item.itemType.id, sm.item.itemType.name, " +
           "sm.warehouse.id, sm.warehouse.warehouseCode, sm.warehouse.name, " +
           "SUM(CASE WHEN sm.movementType LIKE 'OUTBOUND%' OR sm.movementType = 'TRANSFER_OUT' OR sm.movementType = 'ADJUSTMENT_OUT' OR sm.movementType = 'MATERIAL_ISSUE' OR sm.movementType LIKE '%ISSUE%' OR sm.movementType = 'SALES_DISPATCH' OR sm.movementType LIKE '%DISPATCH%' THEN -sm.quantity ELSE sm.quantity END), " +
           "sm.item.unitOfMeasure, " +
           "sm.lotCode, sm.expiryDate) " +
           "FROM StockMovement sm " +
           "LEFT JOIN sm.goodsReceipt gr " +
           "LEFT JOIN sm.openingStock os " +
           "LEFT JOIN sm.stockTransfer st " +
           "LEFT JOIN sm.stockAdjustment sa " +
           "LEFT JOIN sm.materialIssue mi " +
           "LEFT JOIN sm.materialReturn mr " +
           "LEFT JOIN sm.productionReceipt pr " +
           "LEFT JOIN sm.dispatchOrder do " +
           "WHERE sm.organization.id = :orgId " +
           "  AND ((gr IS NOT NULL AND gr.status = com.mandren.entity.GoodsReceiptStatus.POSTED) " +
           "       OR (os IS NOT NULL AND os.status = com.mandren.entity.OpeningStockStatus.POSTED) " +
           "       OR (st IS NOT NULL AND st.status = com.mandren.entity.StockTransferStatus.POSTED) " +
           "       OR (sa IS NOT NULL AND sa.status = com.mandren.entity.StockAdjustmentStatus.POSTED) " +
           "       OR (mi IS NOT NULL AND mi.status = com.mandren.entity.MaterialIssueStatus.POSTED) " +
           "       OR (mr IS NOT NULL AND mr.status = com.mandren.entity.MaterialReturnStatus.POSTED) " +
           "       OR (pr IS NOT NULL AND pr.status = com.mandren.entity.ProductionReceiptStatus.POSTED) " +
           "       OR (do IS NOT NULL AND do.status = com.mandren.entity.DispatchOrderStatus.POSTED) " +
           "       OR sm.movementType = 'SUBCONTRACT_ISSUE' OR sm.movementType = 'SUBCONTRACT_RECEIPT' OR sm.movementType = 'OUTBOUND_RTV' OR sm.movementType = 'MAINTENANCE_ISSUE') " +
           "GROUP BY sm.item.id, sm.item.itemCode, sm.item.name, " +
           "         sm.item.itemType.id, sm.item.itemType.name, " +
           "         sm.warehouse.id, sm.warehouse.warehouseCode, sm.warehouse.name, " +
           "         sm.item.unitOfMeasure, sm.lotCode, sm.expiryDate " +
           "ORDER BY MAX(sm.createdAt) DESC, MAX(sm.id) DESC")
    List<StockOverviewItemResponse> aggregateStockOverview(@Param("orgId") Long orgId);

    @Query("SELECT COUNT(DISTINCT CONCAT(COALESCE(sm.lotCode, ''), '|', sm.item.id, '|', sm.warehouse.id)) " +
           "FROM StockMovement sm " +
           "WHERE sm.organization.id = :orgId " +
           "  AND sm.expiryDate IS NOT NULL " +
           "  AND sm.expiryDate <= :until " +
           "  AND sm.lotCode IS NOT NULL")
    long countLotsExpiringOnOrBefore(@Param("orgId") Long orgId, @Param("until") java.time.LocalDate until);

    @Query("SELECT sm FROM StockMovement sm " +
           "JOIN FETCH sm.item i " +
           "JOIN FETCH sm.warehouse w " +
           "LEFT JOIN FETCH sm.goodsReceipt gr " +
           "LEFT JOIN FETCH sm.openingStock os " +
           "LEFT JOIN FETCH sm.stockTransfer st " +
           "LEFT JOIN FETCH sm.stockAdjustment sa " +
           "LEFT JOIN FETCH sm.materialIssue mi " +
           "LEFT JOIN FETCH sm.materialReturn mr " +
           "LEFT JOIN FETCH sm.productionReceipt pr " +
           "LEFT JOIN FETCH sm.dispatchOrder do " +
           "WHERE sm.organization.id = :orgId " +
           "  AND ((gr IS NOT NULL AND gr.status = com.mandren.entity.GoodsReceiptStatus.POSTED) " +
           "       OR (os IS NOT NULL AND os.status = com.mandren.entity.OpeningStockStatus.POSTED) " +
           "       OR (st IS NOT NULL AND st.status = com.mandren.entity.StockTransferStatus.POSTED) " +
           "       OR (sa IS NOT NULL AND sa.status = com.mandren.entity.StockAdjustmentStatus.POSTED) " +
           "       OR (mi IS NOT NULL AND mi.status = com.mandren.entity.MaterialIssueStatus.POSTED) " +
           "       OR (mr IS NOT NULL AND mr.status = com.mandren.entity.MaterialReturnStatus.POSTED) " +
           "       OR (pr IS NOT NULL AND pr.status = com.mandren.entity.ProductionReceiptStatus.POSTED) " +
           "       OR (do IS NOT NULL AND do.status = com.mandren.entity.DispatchOrderStatus.POSTED) OR sm.movementType = 'MAINTENANCE_ISSUE') " +
           "  AND (:itemId IS NULL OR sm.item.id = :itemId) " +
           "  AND (:warehouseId IS NULL OR sm.warehouse.id = :warehouseId) " +
           "ORDER BY sm.movementDate ASC, sm.id ASC")
    List<StockMovement> findStockLedgerMovements(
            @Param("orgId") Long orgId,
            @Param("itemId") Long itemId,
            @Param("warehouseId") Long warehouseId
    );

    @Query("SELECT COUNT(sm) > 0 FROM StockMovement sm " +
           "LEFT JOIN sm.goodsReceipt gr " +
           "LEFT JOIN sm.openingStock os " +
           "LEFT JOIN sm.stockTransfer st " +
           "LEFT JOIN sm.stockAdjustment sa " +
           "LEFT JOIN sm.materialIssue mi " +
           "LEFT JOIN sm.materialReturn mr " +
           "LEFT JOIN sm.productionReceipt pr " +
           "LEFT JOIN sm.dispatchOrder do " +
           "WHERE sm.organization.id = :orgId " +
           "  AND sm.item.id = :itemId " +
           "  AND sm.warehouse.id = :warehouseId " +
           "  AND ((gr IS NOT NULL AND gr.status = com.mandren.entity.GoodsReceiptStatus.POSTED) " +
           "       OR (os IS NOT NULL AND os.status = com.mandren.entity.OpeningStockStatus.POSTED) " +
           "       OR (st IS NOT NULL AND st.status = com.mandren.entity.StockTransferStatus.POSTED) " +
           "       OR (sa IS NOT NULL AND sa.status = com.mandren.entity.StockAdjustmentStatus.POSTED) " +
           "       OR (mi IS NOT NULL AND mi.status = com.mandren.entity.MaterialIssueStatus.POSTED) " +
           "       OR (mr IS NOT NULL AND mr.status = com.mandren.entity.MaterialReturnStatus.POSTED) " +
           "       OR (pr IS NOT NULL AND pr.status = com.mandren.entity.ProductionReceiptStatus.POSTED) " +
           "       OR (do IS NOT NULL AND do.status = com.mandren.entity.DispatchOrderStatus.POSTED) OR sm.movementType = 'MAINTENANCE_ISSUE')")
    boolean existsPostedMovementForItemAndWarehouse(
            @Param("orgId") Long orgId,
            @Param("itemId") Long itemId,
            @Param("warehouseId") Long warehouseId
    );

    @Query("SELECT COALESCE(SUM(CASE WHEN sm.movementType LIKE 'OUTBOUND%' OR sm.movementType = 'TRANSFER_OUT' OR sm.movementType = 'ADJUSTMENT_OUT' OR sm.movementType = 'MATERIAL_ISSUE' OR sm.movementType LIKE '%ISSUE%' OR sm.movementType = 'SALES_DISPATCH' OR sm.movementType LIKE '%DISPATCH%' THEN -sm.quantity ELSE sm.quantity END), 0) " +
           "FROM StockMovement sm " +
           "LEFT JOIN sm.goodsReceipt gr " +
           "LEFT JOIN sm.openingStock os " +
           "LEFT JOIN sm.stockTransfer st " +
           "LEFT JOIN sm.stockAdjustment sa " +
           "LEFT JOIN sm.materialIssue mi " +
           "LEFT JOIN sm.materialReturn mr " +
           "LEFT JOIN sm.productionReceipt pr " +
           "LEFT JOIN sm.dispatchOrder do " +
           "WHERE sm.organization.id = :orgId " +
           "  AND sm.item.id = :itemId " +
           "  AND sm.warehouse.id = :warehouseId " +
           "  AND ((gr IS NOT NULL AND gr.status = com.mandren.entity.GoodsReceiptStatus.POSTED) " +
           "       OR (os IS NOT NULL AND os.status = com.mandren.entity.OpeningStockStatus.POSTED) " +
           "       OR (st IS NOT NULL AND st.status = com.mandren.entity.StockTransferStatus.POSTED) " +
           "       OR (sa IS NOT NULL AND sa.status = com.mandren.entity.StockAdjustmentStatus.POSTED) " +
           "       OR (mi IS NOT NULL AND mi.status = com.mandren.entity.MaterialIssueStatus.POSTED) " +
           "       OR (mr IS NOT NULL AND mr.status = com.mandren.entity.MaterialReturnStatus.POSTED) " +
           "       OR (pr IS NOT NULL AND pr.status = com.mandren.entity.ProductionReceiptStatus.POSTED) " +
           "       OR (do IS NOT NULL AND do.status = com.mandren.entity.DispatchOrderStatus.POSTED) " +
           "       OR sm.movementType = 'SUBCONTRACT_ISSUE' OR sm.movementType = 'SUBCONTRACT_RECEIPT' OR sm.movementType = 'OUTBOUND_RTV' OR sm.movementType = 'MAINTENANCE_ISSUE')")
    BigDecimal getCurrentStockForItemAndWarehouse(
            @Param("orgId") Long orgId,
            @Param("itemId") Long itemId,
            @Param("warehouseId") Long warehouseId
    );

    @Query("SELECT COALESCE(SUM(CASE WHEN sm.movementType LIKE 'OUTBOUND%' OR sm.movementType = 'TRANSFER_OUT' OR sm.movementType = 'ADJUSTMENT_OUT' OR sm.movementType = 'MATERIAL_ISSUE' OR sm.movementType LIKE '%ISSUE%' OR sm.movementType = 'SALES_DISPATCH' OR sm.movementType LIKE '%DISPATCH%' THEN -sm.quantity ELSE sm.quantity END), 0) " +
           "FROM StockMovement sm " +
           "LEFT JOIN sm.goodsReceipt gr " +
           "LEFT JOIN sm.openingStock os " +
           "LEFT JOIN sm.stockTransfer st " +
           "LEFT JOIN sm.stockAdjustment sa " +
           "LEFT JOIN sm.materialIssue mi " +
           "LEFT JOIN sm.materialReturn mr " +
           "LEFT JOIN sm.productionReceipt pr " +
           "LEFT JOIN sm.dispatchOrder do " +
           "WHERE sm.organization.id = :orgId " +
           "  AND sm.item.id = :itemId " +
           "  AND sm.warehouse.id = :warehouseId " +
           "  AND ((:binId IS NULL AND sm.bin IS NULL) OR sm.bin.id = :binId) " +
           "  AND (:lotCode IS NULL OR UPPER(sm.lotCode) = :lotCode) " +
           "  AND ((gr IS NOT NULL AND gr.status = com.mandren.entity.GoodsReceiptStatus.POSTED) " +
           "       OR (os IS NOT NULL AND os.status = com.mandren.entity.OpeningStockStatus.POSTED) " +
           "       OR (st IS NOT NULL AND st.status = com.mandren.entity.StockTransferStatus.POSTED) " +
           "       OR (sa IS NOT NULL AND sa.status = com.mandren.entity.StockAdjustmentStatus.POSTED) " +
           "       OR (mi IS NOT NULL AND mi.status = com.mandren.entity.MaterialIssueStatus.POSTED) " +
           "       OR (mr IS NOT NULL AND mr.status = com.mandren.entity.MaterialReturnStatus.POSTED) " +
           "       OR (pr IS NOT NULL AND pr.status = com.mandren.entity.ProductionReceiptStatus.POSTED) " +
           "       OR (do IS NOT NULL AND do.status = com.mandren.entity.DispatchOrderStatus.POSTED) " +
           "       OR sm.movementType = 'SUBCONTRACT_ISSUE' OR sm.movementType = 'SUBCONTRACT_RECEIPT' OR sm.movementType = 'OUTBOUND_RTV' OR sm.movementType = 'MAINTENANCE_ISSUE')")
    BigDecimal getStockInBinAndLot(
            @Param("orgId") Long orgId,
            @Param("itemId") Long itemId,
            @Param("warehouseId") Long warehouseId,
            @Param("binId") Long binId,
            @Param("lotCode") String lotCode
    );

    default BigDecimal getCurrentStockForItemWarehouseAndBin(Long orgId, Long itemId, Long warehouseId, Long binId) {
        return getStockInBinAndLot(orgId, itemId, warehouseId, binId, null);
    }

    @Query("SELECT new com.mandren.dto.response.BinStockBalanceResponse(" +
           "sm.item.id, sm.item.itemCode, sm.item.name, sm.item.unitOfMeasure, " +
           "sm.warehouse.id, sm.warehouse.warehouseCode, sm.warehouse.name, " +
           "b.id, b.zone, b.rack, b.binCode, " +
           "SUM(CASE WHEN sm.movementType LIKE 'OUTBOUND%' OR sm.movementType = 'TRANSFER_OUT' OR sm.movementType = 'ADJUSTMENT_OUT' OR sm.movementType = 'MATERIAL_ISSUE' OR sm.movementType LIKE '%ISSUE%' OR sm.movementType = 'SALES_DISPATCH' OR sm.movementType LIKE '%DISPATCH%' THEN -sm.quantity ELSE sm.quantity END)) " +
           "FROM StockMovement sm " +
           "JOIN sm.bin b " +
           "LEFT JOIN sm.goodsReceipt gr " +
           "LEFT JOIN sm.openingStock os " +
           "LEFT JOIN sm.stockTransfer st " +
           "LEFT JOIN sm.stockAdjustment sa " +
           "LEFT JOIN sm.materialIssue mi " +
           "LEFT JOIN sm.materialReturn mr " +
           "LEFT JOIN sm.productionReceipt pr " +
           "LEFT JOIN sm.dispatchOrder do " +
           "WHERE sm.organization.id = :orgId " +
           "  AND (:warehouseId IS NULL OR sm.warehouse.id = :warehouseId) " +
           "  AND (:binId IS NULL OR b.id = :binId) " +
           "  AND ((gr IS NOT NULL AND gr.status = com.mandren.entity.GoodsReceiptStatus.POSTED) " +
           "       OR (os IS NOT NULL AND os.status = com.mandren.entity.OpeningStockStatus.POSTED) " +
           "       OR (st IS NOT NULL AND st.status = com.mandren.entity.StockTransferStatus.POSTED) " +
           "       OR (sa IS NOT NULL AND sa.status = com.mandren.entity.StockAdjustmentStatus.POSTED) " +
           "       OR (mi IS NOT NULL AND mi.status = com.mandren.entity.MaterialIssueStatus.POSTED) " +
           "       OR (mr IS NOT NULL AND mr.status = com.mandren.entity.MaterialReturnStatus.POSTED) " +
           "       OR (pr IS NOT NULL AND pr.status = com.mandren.entity.ProductionReceiptStatus.POSTED) " +
           "       OR (do IS NOT NULL AND do.status = com.mandren.entity.DispatchOrderStatus.POSTED) " +
           "       OR sm.movementType = 'SUBCONTRACT_ISSUE' OR sm.movementType = 'SUBCONTRACT_RECEIPT' OR sm.movementType = 'OUTBOUND_RTV' OR sm.movementType = 'MAINTENANCE_ISSUE') " +
           "GROUP BY sm.item.id, sm.item.itemCode, sm.item.name, sm.item.unitOfMeasure, " +
           "         sm.warehouse.id, sm.warehouse.warehouseCode, sm.warehouse.name, " +
           "         b.id, b.zone, b.rack, b.binCode " +
           "HAVING SUM(CASE WHEN sm.movementType LIKE 'OUTBOUND%' OR sm.movementType = 'TRANSFER_OUT' OR sm.movementType = 'ADJUSTMENT_OUT' OR sm.movementType = 'MATERIAL_ISSUE' OR sm.movementType LIKE '%ISSUE%' OR sm.movementType = 'SALES_DISPATCH' OR sm.movementType LIKE '%DISPATCH%' THEN -sm.quantity ELSE sm.quantity END) <> 0 " +
           "ORDER BY b.zone ASC, b.rack ASC, b.binCode ASC, sm.item.itemCode ASC")
    List<BinStockBalanceResponse> aggregateBinStockBalances(
            @Param("orgId") Long orgId,
            @Param("warehouseId") Long warehouseId,
            @Param("binId") Long binId
    );
}
