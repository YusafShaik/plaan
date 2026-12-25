package com.mandren.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.response.JobCostingReportRowResponse;
import com.mandren.entity.*;
import com.mandren.repository.ProductionOrderRepository;
import com.mandren.repository.StockMovementRepository;
import com.mandren.repository.WorkCenterRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;

/**
 * Computes planned vs. actual job costing (material from valuation movements, labor & overhead
 * from WorkCenter rates x operation minutes), updates ProductionOrder fields, revalues finished
 * goods inventory layers, and generates Job Costing & Margin reports.
 */
@Service
@RequiredArgsConstructor
public class ProductionJobCostingService {

    private static final BigDecimal SIXTY = new BigDecimal("60");
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final StockMovementRepository stockMovementRepository;
    private final WorkCenterRepository workCenterRepository;
    private final ProductionOrderRepository productionOrderRepository;
    private final InventoryValuationService inventoryValuationService;

    /** Computes planned material + planned labor costs from current stock cost & routing work center rates. */
    @Transactional
    public void snapshotPlannedCosts(ProductionOrder order) {
        Long orgId = order.getOrganization().getId();
        Long srcWhId = order.getSourceWarehouse().getId();

        BigDecimal plannedMaterial = BigDecimal.ZERO;
        for (ProductionOrderItem item : order.getItems()) {
            BigDecimal req = nz(item.getRequiredQuantity());
            BigDecimal unitCost = inventoryValuationService.getCurrentWeightedUnitCost(
                    orgId, item.getMaterial().getId(), srcWhId);
            plannedMaterial = plannedMaterial.add(req.multiply(unitCost));
        }
        order.setPlannedMaterialCost(plannedMaterial.setScale(2, RoundingMode.HALF_UP));

        BigDecimal plannedLabor = BigDecimal.ZERO;
        Map<String, WorkCenter> wcCache = new HashMap<>();
        for (ProductionOrderOperation op : order.getOperations()) {
            WorkCenter wc = resolveWorkCenter(orgId, op.getWorkCenterCode(), wcCache);
            if (wc != null) {
                BigDecimal hours = nz(op.getStandardMinutes()).divide(SIXTY, 6, RoundingMode.HALF_UP);
                plannedLabor = plannedLabor.add(hours.multiply(nz(wc.getHourlyRate())));
            }
        }
        order.setPlannedLaborCost(plannedLabor.setScale(2, RoundingMode.HALF_UP));
    }

    /** Recomputes actual costs from StockMovements and Operations, persisting totals and revaluing FG receipts. */
    @Transactional
    public ProductionOrder recalculateAndRevalueOrder(ProductionOrder order) {
        List<StockMovement> movements = order.getId() != null
                ? stockMovementRepository.findByProductionOrderIdOrderByIdAsc(order.getId())
                : List.of();
        JobCosts costs = calculateJobCosts(order, movements);
        order.setActualMaterialCost(costs.material());
        if (costs.plannedLabor().compareTo(BigDecimal.ZERO) > 0 || nz(order.getPlannedLaborCost()).compareTo(BigDecimal.ZERO) == 0) {
            order.setPlannedLaborCost(costs.plannedLabor().setScale(2, RoundingMode.HALF_UP));
        }
        order.setActualLaborCost(costs.labor());
        order.setOverheadCost(costs.overhead());
        BigDecimal totalActual = costs.total();
        order.setTotalActualCost(totalActual);

        BigDecimal receivedQty = nz(order.getReceivedQuantity());
        BigDecimal unitCost = BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        if (receivedQty.compareTo(BigDecimal.ZERO) > 0) {
            unitCost = totalActual.divide(receivedQty, 4, RoundingMode.HALF_UP);
        } else if (nz(order.getProductionQuantity()).compareTo(BigDecimal.ZERO) > 0) {
            unitCost = totalActual.divide(order.getProductionQuantity(), 4, RoundingMode.HALF_UP);
        }
        order.setUnitManufacturedCost(unitCost);

        ProductionOrder saved = productionOrderRepository.save(order);
        List<StockMovement> fgReceipts = movements.stream()
                .filter(movement -> "PRODUCTION_RECEIPT".equals(movement.getMovementType())).toList();
        if (!fgReceipts.isEmpty() && receivedQty.compareTo(BigDecimal.ZERO) > 0) {
            inventoryValuationService.revalueInboundMovements(fgReceipts, unitCost);
        }
        return saved;
    }

    @Transactional(readOnly = true)
    public BigDecimal getCurrentActualCost(ProductionOrder order) {
        return switch (order.getStatus()) {
            case RELEASED, IN_PROGRESS -> calculateJobCosts(order,
                    stockMovementRepository.findByProductionOrderIdOrderByIdAsc(order.getId())).total();
            default -> nz(order.getTotalActualCost());
        };
    }

    private record JobCosts(BigDecimal plannedLabor, BigDecimal material, BigDecimal labor, BigDecimal overhead) {
        BigDecimal total() {
            return material.add(labor).add(overhead);
        }
    }

    private JobCosts calculateJobCosts(ProductionOrder order, List<StockMovement> movements) {
        Long orgId = order.getOrganization().getId();
        BigDecimal actualMaterial = BigDecimal.ZERO;
        for (StockMovement m : movements) {
            if ("MATERIAL_ISSUE".equals(m.getMovementType()) && m.getTotalValue() != null) {
                actualMaterial = actualMaterial.add(m.getTotalValue());
            } else if ("MATERIAL_RETURN".equals(m.getMovementType()) && m.getTotalValue() != null) {
                actualMaterial = actualMaterial.subtract(m.getTotalValue());
            }
        }
        if (actualMaterial.compareTo(BigDecimal.ZERO) < 0) {
            actualMaterial = BigDecimal.ZERO;
        }

        BigDecimal plannedLabor = BigDecimal.ZERO;
        BigDecimal actualLabor = BigDecimal.ZERO;
        BigDecimal overhead = BigDecimal.ZERO;
        Map<String, WorkCenter> wcCache = new HashMap<>();

        boolean treatAllOpsCompleted = order.getStatus() == ProductionOrderStatus.COMPLETED
                || order.getStatus() == ProductionOrderStatus.CLOSED;

        for (ProductionOrderOperation op : order.getOperations()) {
            WorkCenter wc = resolveWorkCenter(orgId, op.getWorkCenterCode(), wcCache);
            if (wc == null) continue;
            BigDecimal plannedHours = nz(op.getStandardMinutes()).divide(SIXTY, 6, RoundingMode.HALF_UP);
            plannedLabor = plannedLabor.add(plannedHours.multiply(nz(wc.getHourlyRate())));

            boolean isCompleted = op.getStatus() == ProductionOrderOperationStatus.COMPLETED;
            if (isCompleted || treatAllOpsCompleted) {
                BigDecimal loggedRun = (isCompleted && op.getActualMinutes() != null)
                        ? op.getActualMinutes()
                        : nz(op.getStandardMinutes());
                BigDecimal totalActualMins = loggedRun.add(nz(op.getSetupMinutes()));
                BigDecimal actualHours = totalActualMins.divide(SIXTY, 6, RoundingMode.HALF_UP);
                actualLabor = actualLabor.add(actualHours.multiply(nz(wc.getHourlyRate())));
                overhead = overhead.add(actualHours.multiply(nz(wc.getOverheadRatePerHour())));
            }
        }

        return new JobCosts(plannedLabor,
                actualMaterial.setScale(2, RoundingMode.HALF_UP), actualLabor.setScale(2, RoundingMode.HALF_UP),
                overhead.setScale(2, RoundingMode.HALF_UP));
    }

    /** Computes current unit manufactured cost to stamp onto newly received Finished Goods movements. */
    @Transactional(readOnly = true)
    public BigDecimal computeCurrentUnitManufacturedCost(ProductionOrder order, BigDecimal additionalReceiptQty) {
        Long orgId = order.getOrganization().getId();
        List<StockMovement> movements = stockMovementRepository.findByProductionOrderIdOrderByIdAsc(order.getId());

        BigDecimal actualMaterial = BigDecimal.ZERO;
        for (StockMovement m : movements) {
            if ("MATERIAL_ISSUE".equals(m.getMovementType()) && m.getTotalValue() != null) {
                actualMaterial = actualMaterial.add(m.getTotalValue());
            } else if ("MATERIAL_RETURN".equals(m.getMovementType()) && m.getTotalValue() != null) {
                actualMaterial = actualMaterial.subtract(m.getTotalValue());
            }
        }
        actualMaterial = actualMaterial.max(BigDecimal.ZERO);

        BigDecimal actualLabor = BigDecimal.ZERO;
        BigDecimal overhead = BigDecimal.ZERO;
        Map<String, WorkCenter> wcCache = new HashMap<>();
        for (ProductionOrderOperation op : order.getOperations()) {
            if (op.getStatus() != ProductionOrderOperationStatus.COMPLETED) continue;
            WorkCenter wc = resolveWorkCenter(orgId, op.getWorkCenterCode(), wcCache);
            if (wc == null) continue;
            BigDecimal hours = nz(op.getStandardMinutes()).divide(SIXTY, 6, RoundingMode.HALF_UP);
            actualLabor = actualLabor.add(hours.multiply(nz(wc.getHourlyRate())));
            overhead = overhead.add(hours.multiply(nz(wc.getOverheadRatePerHour())));
        }

        BigDecimal totalActual = actualMaterial.add(actualLabor).add(overhead);
        BigDecimal projectedReceived = nz(order.getReceivedQuantity()).add(nz(additionalReceiptQty));
        BigDecimal denom = projectedReceived.compareTo(BigDecimal.ZERO) > 0
                ? projectedReceived
                : nz(order.getProductionQuantity());
        if (denom.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        }
        return totalActual.divide(denom, 4, RoundingMode.HALF_UP);
    }

    @Transactional(readOnly = true)
    public List<JobCostingReportRowResponse> getJobCostingReport(
            Long orgId, LocalDate fromDate, LocalDate toDate, ProductionOrderStatus status) {
        List<ProductionOrder> orders = productionOrderRepository.findAll((root, query, cb) -> {
            List<jakarta.persistence.criteria.Predicate> p = new ArrayList<>();
            p.add(cb.equal(root.get("organization").get("id"), orgId));
            if (status != null) {
                p.add(cb.equal(root.get("status"), status));
            } else {
                p.add(cb.notEqual(root.get("status"), ProductionOrderStatus.CANCELLED));
            }
            if (fromDate != null) {
                p.add(cb.greaterThanOrEqualTo(root.get("orderDate"), fromDate));
            }
            if (toDate != null) {
                p.add(cb.lessThanOrEqualTo(root.get("orderDate"), toDate));
            }
            return cb.and(p.toArray(new jakarta.persistence.criteria.Predicate[0]));
        });

        orders.sort(Comparator.comparing(ProductionOrder::getId).reversed());
        List<JobCostingReportRowResponse> rows = new ArrayList<>(orders.size());

        for (ProductionOrder order : orders) {
            BigDecimal plannedMat = nz(order.getPlannedMaterialCost()).setScale(2, RoundingMode.HALF_UP);
            BigDecimal actualMat = nz(order.getActualMaterialCost()).setScale(2, RoundingMode.HALF_UP);
            BigDecimal plannedLab = nz(order.getPlannedLaborCost()).setScale(2, RoundingMode.HALF_UP);
            BigDecimal actualLab = nz(order.getActualLaborCost()).setScale(2, RoundingMode.HALF_UP);
            BigDecimal overhead = nz(order.getOverheadCost()).setScale(2, RoundingMode.HALF_UP);

            BigDecimal totalPlanned = plannedMat.add(plannedLab).setScale(2, RoundingMode.HALF_UP);
            BigDecimal totalActual = actualMat.add(actualLab).add(overhead).setScale(2, RoundingMode.HALF_UP);

            BigDecimal matVar = actualMat.subtract(plannedMat).setScale(2, RoundingMode.HALF_UP);
            BigDecimal labVar = actualLab.subtract(plannedLab).setScale(2, RoundingMode.HALF_UP);
            BigDecimal totalVar = totalActual.subtract(totalPlanned).setScale(2, RoundingMode.HALF_UP);

            BigDecimal receivedQty = nz(order.getReceivedQuantity());
            BigDecimal unitCost = nz(order.getUnitManufacturedCost());
            if (unitCost.compareTo(BigDecimal.ZERO) == 0 && totalActual.compareTo(BigDecimal.ZERO) > 0 && receivedQty.compareTo(BigDecimal.ZERO) > 0) {
                unitCost = totalActual.divide(receivedQty, 4, RoundingMode.HALF_UP);
            }

            Long soId = order.getSalesOrder() != null ? order.getSalesOrder().getId() : null;
            String soNumber = order.getSalesOrder() != null ? order.getSalesOrder().getOrderNumber() : null;
            String currency = order.getOrganization().getBaseCurrency() != null
                    ? order.getOrganization().getBaseCurrency()
                    : "INR";

            BigDecimal salesRevenue = null;
            BigDecimal marginAmt = null;
            BigDecimal marginPct = null;
            if (order.getSalesOrderItem() != null) {
                SalesOrderItem soLine = order.getSalesOrderItem();
                BigDecimal qtyForRevenue = receivedQty.compareTo(BigDecimal.ZERO) > 0
                        ? receivedQty
                        : nz(order.getProductionQuantity());
                BigDecimal ordered = nz(soLine.getOrderedQuantity());
                BigDecimal netLineValue = nz(soLine.getTaxableAmount()).compareTo(BigDecimal.ZERO) > 0
                        ? nz(soLine.getTaxableAmount())
                        : nz(soLine.getLineAmount());
                if (ordered.compareTo(BigDecimal.ZERO) > 0) {
                    salesRevenue = netLineValue
                            .multiply(qtyForRevenue)
                            .divide(ordered, 2, RoundingMode.HALF_UP);
                } else {
                    salesRevenue = nz(soLine.getUnitPrice()).multiply(qtyForRevenue).setScale(2, RoundingMode.HALF_UP);
                }
                marginAmt = salesRevenue.subtract(totalActual).setScale(2, RoundingMode.HALF_UP);
                marginPct = salesRevenue.compareTo(BigDecimal.ZERO) > 0
                        ? marginAmt.multiply(HUNDRED).divide(salesRevenue, 2, RoundingMode.HALF_UP)
                        : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            }

            rows.add(new JobCostingReportRowResponse(
                    order.getId(),
                    order.getOrderNumber(),
                    order.getOrderDate(),
                    order.getProduct().getItemCode(),
                    order.getProduct().getName(),
                    order.getStatus(),
                    order.getProductionQuantity(),
                    receivedQty,
                    nz(order.getScrapQuantity()),
                    order.isShortClosed(),
                    plannedMat,
                    actualMat,
                    matVar,
                    plannedLab,
                    actualLab,
                    labVar,
                    overhead,
                    totalPlanned,
                    totalActual,
                    totalVar,
                    unitCost,
                    soId,
                    soNumber,
                    salesRevenue,
                    marginAmt,
                    marginPct,
                    currency
            ));
        }
        return rows;
    }

    private WorkCenter resolveWorkCenter(Long orgId, String code, Map<String, WorkCenter> cache) {
        if (code == null || code.isBlank()) return null;
        String key = code.trim().toUpperCase(Locale.ROOT);
        if (cache.containsKey(key)) return cache.get(key);
        WorkCenter wc = workCenterRepository.findByOrganizationIdAndCodeIgnoreCase(orgId, key).orElse(null);
        cache.put(key, wc);
        return wc;
    }

    private static BigDecimal nz(BigDecimal val) {
        return val != null ? val : BigDecimal.ZERO;
    }
}
