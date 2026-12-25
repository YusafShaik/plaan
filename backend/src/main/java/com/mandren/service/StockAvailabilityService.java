package com.mandren.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.entity.FinishedGoodsInspectionStatus;
import com.mandren.entity.IncomingInspectionStatus;
import com.mandren.entity.StockReservationRefType;
import com.mandren.repository.FinishedGoodsInspectionRepository;
import com.mandren.repository.IncomingInspectionRepository;
import com.mandren.repository.StockMovementRepository;
import com.mandren.repository.StockReservationRepository;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Available for use = On Hand − Pending Inspection − Rejected − Active Reserved.
 * Pending/rejected include both Incoming (IQC) and Finished Goods (FGI) holds.
 * Active Reserved tracks soft-allocated stock for confirmed Sales Orders & released Production Orders.
 */
@Service
@RequiredArgsConstructor
public class StockAvailabilityService {

    private final StockMovementRepository stockMovementRepository;
    private final IncomingInspectionRepository incomingInspectionRepository;
    private final FinishedGoodsInspectionRepository finishedGoodsInspectionRepository;
    private final StockReservationRepository stockReservationRepository;

    @Transactional(readOnly = true)
    public BigDecimal getOnHand(Long orgId, Long itemId, Long warehouseId) {
        BigDecimal onHand = stockMovementRepository.getCurrentStockForItemAndWarehouse(orgId, itemId, warehouseId);
        return onHand != null ? onHand : BigDecimal.ZERO;
    }

    @Transactional(readOnly = true)
    public BigDecimal getPendingInspection(Long orgId, Long itemId, Long warehouseId) {
        BigDecimal iqc = incomingInspectionRepository.sumReceivedForStatuses(
                orgId, itemId, warehouseId,
                List.of(IncomingInspectionStatus.PENDING, IncomingInspectionStatus.DRAFT));
        BigDecimal fgi = finishedGoodsInspectionRepository.sumReceivedForStatuses(
                orgId, itemId, warehouseId,
                List.of(FinishedGoodsInspectionStatus.PENDING, FinishedGoodsInspectionStatus.DRAFT));
        return nullToZero(iqc).add(nullToZero(fgi));
    }

    @Transactional(readOnly = true)
    public BigDecimal getRejected(Long orgId, Long itemId, Long warehouseId) {
        BigDecimal iqc = incomingInspectionRepository.sumRejectedCompleted(orgId, itemId, warehouseId);
        BigDecimal fgi = finishedGoodsInspectionRepository.sumRejectedCompleted(orgId, itemId, warehouseId);
        return nullToZero(iqc).add(nullToZero(fgi));
    }

    @Transactional(readOnly = true)
    public BigDecimal getReserved(Long orgId, Long itemId, Long warehouseId) {
        return nullToZero(stockReservationRepository.sumActiveRemaining(orgId, itemId, warehouseId));
    }

    @Transactional(readOnly = true)
    public BigDecimal getAvailable(Long orgId, Long itemId, Long warehouseId) {
        BigDecimal available = getOnHand(orgId, itemId, warehouseId)
                .subtract(getPendingInspection(orgId, itemId, warehouseId))
                .subtract(getRejected(orgId, itemId, warehouseId))
                .subtract(getReserved(orgId, itemId, warehouseId));
        return available.compareTo(BigDecimal.ZERO) < 0 ? BigDecimal.ZERO : available;
    }

    /** Availability from the perspective of an order already holding its own active reservation. */
    @Transactional(readOnly = true)
    public BigDecimal getAvailableExcludingReference(
            Long orgId,
            Long itemId,
            Long warehouseId,
            StockReservationRefType refType,
            Long refId
    ) {
        BigDecimal otherReserved = refType != null && refId != null
                ? nullToZero(stockReservationRepository.sumActiveRemainingExcludingRef(orgId, itemId, warehouseId, refType, refId))
                : getReserved(orgId, itemId, warehouseId);
        BigDecimal available = getOnHand(orgId, itemId, warehouseId)
                .subtract(getPendingInspection(orgId, itemId, warehouseId))
                .subtract(getRejected(orgId, itemId, warehouseId))
                .subtract(otherReserved);
        return available.compareTo(BigDecimal.ZERO) < 0 ? BigDecimal.ZERO : available;
    }

    @Transactional(readOnly = true)
    public Map<String, BigDecimal> getReservedMap(Long orgId) {
        Map<String, BigDecimal> map = new HashMap<>();
        for (Object[] row : stockReservationRepository.sumActiveRemainingGrouped(orgId)) {
            Long itemId = (Long) row[0];
            Long warehouseId = (Long) row[1];
            BigDecimal reserved = row[2] != null ? (BigDecimal) row[2] : BigDecimal.ZERO;
            map.put(itemId + ":" + warehouseId, reserved);
        }
        return map;
    }

    @Transactional(readOnly = true)
    public BigDecimal getOnHandAcrossOrg(Long orgId, Long itemId) {
        return stockMovementRepository.aggregateStockOverview(orgId).stream()
                .filter(row -> itemId.equals(row.itemId()))
                .map(row -> row.onHandQuantity() != null ? row.onHandQuantity() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    @Transactional(readOnly = true)
    public BigDecimal getReservedAcrossOrg(Long orgId, Long itemId) {
        return stockReservationRepository.sumActiveRemainingByItem(orgId).stream()
                .filter(row -> itemId.equals(row[0]))
                .map(row -> row[1] != null ? (BigDecimal) row[1] : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    @Transactional(readOnly = true)
    public BigDecimal getAvailableAcrossOrg(Long orgId, Long itemId) {
        return stockMovementRepository.aggregateStockOverview(orgId).stream()
                .filter(row -> itemId.equals(row.itemId()))
                .map(row -> row.warehouseId())
                .distinct()
                .map(whId -> getAvailable(orgId, itemId, whId))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /** Map key: itemId + ":" + warehouseId → [pending, rejected] */
    @Transactional(readOnly = true)
    public Map<String, BigDecimal[]> getHoldsMap(Long orgId) {
        Map<String, BigDecimal[]> map = new HashMap<>();
        mergeHolds(map, incomingInspectionRepository.sumHoldsByItemAndWarehouse(orgId));
        mergeHolds(map, finishedGoodsInspectionRepository.sumHoldsByItemAndWarehouse(orgId));
        return map;
    }

    private void mergeHolds(Map<String, BigDecimal[]> map, List<Object[]> rows) {
        for (Object[] row : rows) {
            Long itemId = (Long) row[0];
            Long warehouseId = (Long) row[1];
            BigDecimal pending = row[2] != null ? (BigDecimal) row[2] : BigDecimal.ZERO;
            BigDecimal rejected = row[3] != null ? (BigDecimal) row[3] : BigDecimal.ZERO;
            String key = itemId + ":" + warehouseId;
            BigDecimal[] existing = map.getOrDefault(key, new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            map.put(key, new BigDecimal[]{
                    existing[0].add(pending),
                    existing[1].add(rejected)
            });
        }
    }

    private static BigDecimal nullToZero(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }
}
