package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.response.LowStockAlertResponse;
import com.mandren.dto.response.StockReservationResponse;
import com.mandren.entity.*;
import com.mandren.repository.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

/**
 * Manages soft stock reservations (Sales Orders & Production Orders) under StockLock
 * and calculates min/max reorder alerts across warehouse inventory + open POs.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class StockReservationService {

    private final StockReservationRepository reservationRepository;
    private final StockAvailabilityService stockAvailabilityService;
    private final StockLockService stockLockService;
    private final OrganizationConfigRepository orgConfigRepository;
    private final ItemRepository itemRepository;
    private final PurchaseOrderRepository purchaseOrderRepository;
    private final GoodsReceiptItemRepository goodsReceiptItemRepository;

    public boolean isStrictReservation(Long orgId) {
        return orgConfigRepository.findByOrganizationId(orgId)
                .map(cfg -> cfg.getFlowPolicies() != null && cfg.getFlowPolicies().isStrictStockReservation())
                .orElse(false);
    }

    /** Reserves available warehouse stock for a confirmed Sales Order under pessimistic StockLock. */
    @Transactional
    public void reserveForSalesOrder(SalesOrder order) {
        reserveForSalesOrder(order, isStrictReservation(order.getOrganization().getId()));
    }

    @Transactional
    public void reserveForSalesOrder(SalesOrder order, boolean strict) {
        if (order == null || order.getItems().isEmpty()) {
            return;
        }
        Organization org = order.getOrganization();
        Warehouse wh = order.getDispatchWarehouse();

        Map<Long, BigDecimal> qtyByItem = new LinkedHashMap<>();
        Map<Long, Item> itemsById = new LinkedHashMap<>();
        for (SalesOrderItem line : order.getItems()) {
            BigDecimal ordered = nz(line.getOrderedQuantity());
            BigDecimal dispatched = nz(line.getDispatchedQuantity());
            BigDecimal pending = ordered.subtract(dispatched).max(BigDecimal.ZERO);
            if (pending.compareTo(BigDecimal.ZERO) > 0) {
                qtyByItem.merge(line.getItem().getId(), pending, BigDecimal::add);
                itemsById.putIfAbsent(line.getItem().getId(), line.getItem());
            }
        }

        reserveLockedLines(org, wh, StockReservationRefType.SALES_ORDER, order.getId(),
                order.getOrderNumber(), qtyByItem, itemsById, strict);
    }

    /** Reserves available component stock from source warehouse when a Production Order is released. */
    @Transactional
    public void reserveForProductionOrder(ProductionOrder order) {
        reserveForProductionOrder(order, isStrictReservation(order.getOrganization().getId()));
    }

    @Transactional
    public void reserveForProductionOrder(ProductionOrder order, boolean strict) {
        if (order == null || order.getItems().isEmpty()) {
            return;
        }
        Organization org = order.getOrganization();
        Warehouse wh = order.getSourceWarehouse();

        Map<Long, BigDecimal> qtyByItem = new LinkedHashMap<>();
        Map<Long, Item> itemsById = new LinkedHashMap<>();
        for (ProductionOrderItem line : order.getItems()) {
            BigDecimal pending = nz(line.getPendingQuantity());
            if (pending.compareTo(BigDecimal.ZERO) > 0) {
                qtyByItem.merge(line.getMaterial().getId(), pending, BigDecimal::add);
                itemsById.putIfAbsent(line.getMaterial().getId(), line.getMaterial());
            }
        }

        reserveLockedLines(org, wh, StockReservationRefType.PRODUCTION_ORDER, order.getId(),
                order.getOrderNumber(), qtyByItem, itemsById, strict);
    }

    private void reserveLockedLines(
            Organization org,
            Warehouse warehouse,
            StockReservationRefType refType,
            Long refId,
            String refNumber,
            Map<Long, BigDecimal> qtyByItem,
            Map<Long, Item> itemsById,
            boolean strict
    ) {
        if (qtyByItem.isEmpty()) {
            return;
        }

        releaseReservations(org.getId(), refType, refId);

        List<Long> sortedItemIds = qtyByItem.keySet().stream().sorted().toList();
        for (Long itemId : sortedItemIds) {
            Item item = itemsById.get(itemId);
            stockLockService.lockItemWarehouse(org, item, warehouse);
            BigDecimal needed = qtyByItem.get(itemId).setScale(3, RoundingMode.HALF_UP);
            BigDecimal available = stockAvailabilityService.getAvailable(org.getId(), itemId, warehouse.getId());

            if (strict && available.compareTo(needed) < 0) {
                throw new IllegalStateException("Insufficient available stock to reserve " + item.getName()
                        + " in " + warehouse.getName() + " (need " + needed + ", available " + available + ")");
            }

            BigDecimal alloc = needed.min(available).max(BigDecimal.ZERO).setScale(3, RoundingMode.HALF_UP);
            if (alloc.compareTo(BigDecimal.ZERO) > 0) {
                reservationRepository.save(StockReservation.builder()
                        .organization(org)
                        .item(item)
                        .warehouse(warehouse)
                        .referenceType(refType)
                        .referenceId(refId)
                        .referenceNumber(refNumber)
                        .reservedQty(alloc)
                        .fulfilledQty(BigDecimal.ZERO.setScale(3, RoundingMode.HALF_UP))
                        .status(StockReservationStatus.ACTIVE)
                        .build());
            }
        }
    }

    /** Consumes reserved quantity upon dispatch or material issue, closing reservation when fulfilled. */
    @Transactional
    public void consumeReservation(
            Long orgId,
            StockReservationRefType refType,
            Long refId,
            Long itemId,
            Long warehouseId,
            BigDecimal consumedQty
    ) {
        BigDecimal toConsume = nz(consumedQty);
        if (toConsume.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        List<StockReservation> active = reservationRepository
                .findByOrganizationIdAndReferenceTypeAndReferenceIdAndItemIdAndWarehouseIdAndStatusOrderByIdAsc(
                        orgId, refType, refId, itemId, warehouseId, StockReservationStatus.ACTIVE);

        for (StockReservation res : active) {
            if (toConsume.compareTo(BigDecimal.ZERO) <= 0) break;
            BigDecimal remaining = res.getRemainingQty();
            if (remaining.compareTo(BigDecimal.ZERO) <= 0) {
                res.setStatus(StockReservationStatus.FULFILLED);
                reservationRepository.save(res);
                continue;
            }
            BigDecimal apply = remaining.min(toConsume);
            res.setFulfilledQty(res.getFulfilledQty().add(apply).setScale(3, RoundingMode.HALF_UP));
            if (res.getFulfilledQty().compareTo(res.getReservedQty()) >= 0) {
                res.setStatus(StockReservationStatus.FULFILLED);
            }
            reservationRepository.save(res);
            toConsume = toConsume.subtract(apply);
        }
    }

    /** Releases all active reservations held by an order (on cancel or closure). */
    @Transactional
    public void releaseReservations(Long orgId, StockReservationRefType refType, Long refId) {
        List<StockReservation> active = reservationRepository
                .findByOrganizationIdAndReferenceTypeAndReferenceIdAndStatus(
                        orgId, refType, refId, StockReservationStatus.ACTIVE);
        if (active.isEmpty()) {
            return;
        }
        for (StockReservation res : active) {
            res.setStatus(StockReservationStatus.RELEASED);
        }
        reservationRepository.saveAll(active);
    }

    @Transactional(readOnly = true)
    public List<StockReservationResponse> getActiveReservations(Long orgId, StockReservationRefType refType, Long refId) {
        List<StockReservation> list = (refType != null && refId != null)
                ? reservationRepository.findByOrganizationIdAndReferenceTypeAndReferenceIdAndStatus(
                        orgId, refType, refId, StockReservationStatus.ACTIVE)
                : reservationRepository.findByOrganizationIdAndStatus(orgId, StockReservationStatus.ACTIVE);
        return list.stream()
                .map(r -> new StockReservationResponse(
                        r.getId(),
                        r.getItem().getId(),
                        r.getItem().getItemCode(),
                        r.getItem().getName(),
                        r.getWarehouse().getId(),
                        r.getWarehouse().getWarehouseCode(),
                        r.getWarehouse().getName(),
                        r.getReferenceType(),
                        r.getReferenceId(),
                        r.getReferenceNumber(),
                        r.getReservedQty(),
                        r.getFulfilledQty(),
                        r.getRemainingQty(),
                        r.getStatus(),
                        r.getCreatedAt()
                ))
                .toList();
    }

    /** Computes low-stock items where Available + On-Order < Reorder Level (or Safety Stock). */
    @Transactional(readOnly = true)
    public List<LowStockAlertResponse> getLowStockAlerts(Long orgId) {
        List<Item> configured = itemRepository.findByOrganizationIdAndActiveTrue(orgId).stream()
                .filter(it -> nz(it.getReorderLevel()).compareTo(BigDecimal.ZERO) > 0
                        || nz(it.getSafetyStock()).compareTo(BigDecimal.ZERO) > 0)
                .toList();
        if (configured.isEmpty()) {
            return List.of();
        }

        Map<Long, BigDecimal> onOrderMap = computeOnOrderByItem(orgId);
        Map<Long, BigDecimal> reservedByItem = new HashMap<>();
        for (Object[] row : reservationRepository.sumActiveRemainingByItem(orgId)) {
            reservedByItem.put((Long) row[0], nz((BigDecimal) row[1]));
        }
        List<LowStockAlertResponse> alerts = new ArrayList<>();

        for (Item item : configured) {
            BigDecimal reserved = reservedByItem.getOrDefault(item.getId(), BigDecimal.ZERO);
            BigDecimal available = stockAvailabilityService.getAvailableAcrossOrg(orgId, item.getId());
            BigDecimal onHand = computeOnHandAcrossOrg(orgId, item.getId());
            BigDecimal onOrder = onOrderMap.getOrDefault(item.getId(), BigDecimal.ZERO);
            BigDecimal netProjected = available.add(onOrder);

            BigDecimal reorder = nz(item.getReorderLevel());
            BigDecimal safety = nz(item.getSafetyStock());
            BigDecimal threshold = reorder.compareTo(BigDecimal.ZERO) > 0 ? reorder : safety;

            if (netProjected.compareTo(threshold) < 0) {
                BigDecimal target = nz(item.getMaxStockLevel()).compareTo(threshold) > 0
                        ? nz(item.getMaxStockLevel())
                        : threshold;
                BigDecimal suggested = target.subtract(netProjected).max(BigDecimal.ZERO).setScale(3, RoundingMode.HALF_UP);
                String severity = (available.compareTo(BigDecimal.ZERO) <= 0
                        || (safety.compareTo(BigDecimal.ZERO) > 0 && available.compareTo(safety) <= 0))
                        ? "CRITICAL"
                        : "LOW";
                alerts.add(new LowStockAlertResponse(
                        item.getId(),
                        item.getItemCode(),
                        item.getName(),
                        item.getItemType() != null ? item.getItemType().getName() : null,
                        item.getUnitOfMeasure(),
                        item.getReorderLevel(),
                        item.getSafetyStock(),
                        item.getMaxStockLevel(),
                        item.getLeadTimeDays(),
                        onHand.setScale(3, RoundingMode.HALF_UP),
                        reserved.setScale(3, RoundingMode.HALF_UP),
                        available.setScale(3, RoundingMode.HALF_UP),
                        onOrder.setScale(3, RoundingMode.HALF_UP),
                        netProjected.setScale(3, RoundingMode.HALF_UP),
                        suggested,
                        severity
                ));
            }
        }

        alerts.sort(Comparator
                .comparing((LowStockAlertResponse a) -> "CRITICAL".equals(a.severity()) ? 0 : 1)
                .thenComparing(LowStockAlertResponse::itemCode));
        return alerts;
    }

    private BigDecimal computeOnHandAcrossOrg(Long orgId, Long itemId) {
        return stockAvailabilityService.getOnHandAcrossOrg(orgId, itemId);
    }

    private Map<Long, BigDecimal> computeOnOrderByItem(Long orgId) {
        List<PurchaseOrder> openPos = purchaseOrderRepository.findByOrganizationIdAndStatusInOrderByCreatedAtDesc(
                orgId,
                List.of(PurchaseOrderStatus.DRAFT, PurchaseOrderStatus.ISSUED, PurchaseOrderStatus.PARTIALLY_RECEIVED));
        if (openPos.isEmpty()) {
            return Map.of();
        }
        List<Long> poItemIds = new ArrayList<>();
        for (PurchaseOrder po : openPos) {
            for (PurchaseOrderItem line : po.getItems()) {
                poItemIds.add(line.getId());
            }
        }
        if (poItemIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, BigDecimal> receivedByLine = new HashMap<>();
        for (Object[] row : goodsReceiptItemRepository.sumPostedReceivedQuantityByPoItemIds(poItemIds)) {
            receivedByLine.put((Long) row[0], nz((BigDecimal) row[1]));
        }
        Map<Long, BigDecimal> onOrder = new HashMap<>();
        for (PurchaseOrder po : openPos) {
            for (PurchaseOrderItem line : po.getItems()) {
                BigDecimal pending = nz(line.getQuantity()).subtract(receivedByLine.getOrDefault(line.getId(), BigDecimal.ZERO));
                if (pending.compareTo(BigDecimal.ZERO) > 0) {
                    onOrder.merge(line.getItem().getId(), pending, BigDecimal::add);
                }
            }
        }
        return onOrder;
    }

    private static BigDecimal nz(BigDecimal val) {
        return val != null ? val : BigDecimal.ZERO;
    }
}
