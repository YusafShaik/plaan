package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.StockReservation;
import com.mandren.entity.StockReservationRefType;
import com.mandren.entity.StockReservationStatus;

import java.math.BigDecimal;
import java.util.List;

@Repository
public interface StockReservationRepository extends JpaRepository<StockReservation, Long> {

    @Query("""
        SELECT COALESCE(SUM(r.reservedQty - r.fulfilledQty), 0)
        FROM StockReservation r
        WHERE r.organization.id = :orgId
          AND r.item.id = :itemId
          AND r.warehouse.id = :warehouseId
          AND r.status = com.mandren.entity.StockReservationStatus.ACTIVE
    """)
    BigDecimal sumActiveRemaining(
            @Param("orgId") Long orgId,
            @Param("itemId") Long itemId,
            @Param("warehouseId") Long warehouseId
    );

    @Query("""
        SELECT COALESCE(SUM(r.reservedQty - r.fulfilledQty), 0)
        FROM StockReservation r
        WHERE r.organization.id = :orgId
          AND r.item.id = :itemId
          AND r.warehouse.id = :warehouseId
          AND r.status = com.mandren.entity.StockReservationStatus.ACTIVE
          AND NOT (r.referenceType = :refType AND r.referenceId = :refId)
    """)
    BigDecimal sumActiveRemainingExcludingRef(
            @Param("orgId") Long orgId,
            @Param("itemId") Long itemId,
            @Param("warehouseId") Long warehouseId,
            @Param("refType") StockReservationRefType refType,
            @Param("refId") Long refId
    );

    @Query("""
        SELECT r.item.id, r.warehouse.id, COALESCE(SUM(r.reservedQty - r.fulfilledQty), 0)
        FROM StockReservation r
        WHERE r.organization.id = :orgId
          AND r.status = com.mandren.entity.StockReservationStatus.ACTIVE
        GROUP BY r.item.id, r.warehouse.id
    """)
    List<Object[]> sumActiveRemainingGrouped(@Param("orgId") Long orgId);

    @Query("""
        SELECT r.item.id, COALESCE(SUM(r.reservedQty - r.fulfilledQty), 0)
        FROM StockReservation r
        WHERE r.organization.id = :orgId
          AND r.status = com.mandren.entity.StockReservationStatus.ACTIVE
        GROUP BY r.item.id
    """)
    List<Object[]> sumActiveRemainingByItem(@Param("orgId") Long orgId);

    List<StockReservation> findByOrganizationIdAndStatus(Long orgId, StockReservationStatus status);

    List<StockReservation> findByOrganizationIdAndReferenceTypeAndReferenceIdAndStatus(
            Long orgId,
            StockReservationRefType referenceType,
            Long referenceId,
            StockReservationStatus status
    );

    List<StockReservation> findByOrganizationIdAndReferenceTypeAndReferenceIdAndItemIdAndWarehouseIdAndStatusOrderByIdAsc(
            Long orgId,
            StockReservationRefType referenceType,
            Long referenceId,
            Long itemId,
            Long warehouseId,
            StockReservationStatus status
    );
}
