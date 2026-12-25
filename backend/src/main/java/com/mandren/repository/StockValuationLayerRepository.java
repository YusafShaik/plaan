package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.StockValuationLayer;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;

@Repository
public interface StockValuationLayerRepository extends JpaRepository<StockValuationLayer, Long> {

    List<StockValuationLayer> findBySourceMovementIdIn(Collection<Long> movementIds);

    @Query("SELECT l FROM StockValuationLayer l " +
           "WHERE l.organization.id = :orgId " +
           "AND l.item.id = :itemId " +
           "AND l.warehouse.id = :warehouseId " +
           "AND l.remainingQty > 0 " +
           "ORDER BY l.receivedAt ASC, l.id ASC")
    List<StockValuationLayer> findOpenLayersFifo(
            @Param("orgId") Long orgId,
            @Param("itemId") Long itemId,
            @Param("warehouseId") Long warehouseId);

    @Query("SELECT l FROM StockValuationLayer l " +
           "JOIN FETCH l.item i " +
           "LEFT JOIN FETCH i.itemType " +
           "JOIN FETCH l.warehouse w " +
           "WHERE l.organization.id = :orgId " +
           "AND l.remainingQty > 0 " +
           "ORDER BY w.warehouseCode ASC, i.itemCode ASC, l.id ASC")
    List<StockValuationLayer> findAllOpenLayersWithDetails(@Param("orgId") Long orgId);

    @Query("SELECT COALESCE(SUM(l.remainingQty), 0) FROM StockValuationLayer l " +
           "WHERE l.organization.id = :orgId AND l.item.id = :itemId AND l.warehouse.id = :warehouseId AND l.remainingQty > 0")
    BigDecimal sumRemainingQty(
            @Param("orgId") Long orgId,
            @Param("itemId") Long itemId,
            @Param("warehouseId") Long warehouseId);
}
