package com.mandren.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.StockLock;

import java.util.Optional;

@Repository
public interface StockLockRepository extends JpaRepository<StockLock, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT s FROM StockLock s
        WHERE s.organization.id = :orgId
          AND s.item.id = :itemId
          AND s.warehouse.id = :warehouseId
        """)
    Optional<StockLock> findForUpdate(
            @Param("orgId") Long orgId,
            @Param("itemId") Long itemId,
            @Param("warehouseId") Long warehouseId);

    @Modifying
    @Query(value = """
        INSERT INTO stock_locks (organization_id, item_id, warehouse_id, created_at, updated_at)
        VALUES (:orgId, :itemId, :warehouseId, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT (organization_id, item_id, warehouse_id) DO NOTHING
        """, nativeQuery = true)
    void insertIgnore(
            @Param("orgId") Long orgId,
            @Param("itemId") Long itemId,
            @Param("warehouseId") Long warehouseId);
}
