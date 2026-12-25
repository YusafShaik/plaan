package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Multi-level Net-Requirements MRP Engine: aggregates demand from Sales Orders,
 * Production Orders, and safety stock; nets against usable stock + open POs/MOs;
 * explodes shortages top-down respecting BOM yields; and generates Draft POs / Planned MOs.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MrpPlanningService {

    private static final String MRP_PREFIX = "MRP-";
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final MrpRunRepository mrpRunRepository;
    private final MrpSuggestionRepository mrpSuggestionRepository;
    private final OrganizationRepository organizationRepository;
    private final ItemRepository itemRepository;
    private final BomRepository bomRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final ProductionOrderRepository productionOrderRepository;
    private final PurchaseOrderRepository purchaseOrderRepository;
    private final GoodsReceiptItemRepository goodsReceiptItemRepository;
    private final SupplierRepository supplierRepository;
    private final WarehouseRepository warehouseRepository;
    private final StockAvailabilityService stockAvailabilityService;
    private final InventoryValuationService inventoryValuationService;
    private final PurchaseOrderService purchaseOrderService;
    private final ProductionOrderService productionOrderService;

    @Transactional
    public MrpRunResponse executeRun(Long orgId, Integer horizonDaysInput, String triggeredBy) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        int horizonDays = (horizonDaysInput != null && horizonDaysInput > 0) ? horizonDaysInput : 30;
        LocalDate today = LocalDate.now();
        LocalDate horizonEnd = today.plusDays(horizonDays);

        List<Item> activeItems = itemRepository.findByOrganizationIdAndActiveTrue(orgId);
        Map<Long, Item> itemById = new LinkedHashMap<>();
        for (Item it : activeItems) {
            itemById.put(it.getId(), it);
        }

        List<Bom> activeBoms = bomRepository.findByOrganizationIdAndStatus(orgId, BomStatus.ACTIVE);
        Map<Long, Bom> bomByProductId = new HashMap<>();
        activeBoms.stream()
                .filter(b -> (b.getEffectiveFrom() == null || !today.isBefore(b.getEffectiveFrom()))
                        && (b.getEffectiveTo() == null || !today.isAfter(b.getEffectiveTo())))
                .sorted(Comparator
                        .comparing(Bom::isDefaultBom).reversed()
                        .thenComparing(Bom::getEffectiveFrom, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Bom::getId, Comparator.reverseOrder()))
                .forEach(bom -> bomByProductId.putIfAbsent(bom.getProduct().getId(), bom));

        // 1. Seed independent gross demand & scheduled supply within horizon
        Map<Long, BigDecimal> grossDemand = new LinkedHashMap<>();
        Map<Long, LocalDate> earliestReqDate = new LinkedHashMap<>();
        Map<Long, BigDecimal> scheduledMoSupply = new HashMap<>();

        List<SalesOrder> openSos = salesOrderRepository.findByOrganizationIdAndStatusInOrderByCreatedAtDesc(
                orgId, List.of(SalesOrderStatus.CONFIRMED, SalesOrderStatus.PARTIALLY_DISPATCHED));
        for (SalesOrder so : openSos) {
            LocalDate due = so.getExpectedDeliveryDate() != null ? so.getExpectedDeliveryDate() : so.getOrderDate();
            if (so.getExpectedDeliveryDate() != null && so.getExpectedDeliveryDate().isAfter(horizonEnd)) {
                continue;
            }
            for (SalesOrderItem line : so.getItems()) {
                BigDecimal pending = nz(line.getOrderedQuantity()).subtract(nz(line.getDispatchedQuantity())).max(BigDecimal.ZERO);
                if (pending.compareTo(BigDecimal.ZERO) > 0) {
                    Long itemId = line.getItem().getId();
                    grossDemand.merge(itemId, pending, BigDecimal::add);
                    mergeEarliestDate(earliestReqDate, itemId, due != null ? due : today);
                }
            }
        }

        List<ProductionOrder> openMos = productionOrderRepository.findByOrganizationIdAndStatusIn(
                orgId, List.of(ProductionOrderStatus.DRAFT, ProductionOrderStatus.RELEASED, ProductionOrderStatus.IN_PROGRESS));
        for (ProductionOrder mo : openMos) {
            LocalDate end = mo.getPlannedEndDate() != null ? mo.getPlannedEndDate() : mo.getOrderDate();
            if (mo.getPlannedEndDate() != null && mo.getPlannedEndDate().isAfter(horizonEnd)) {
                continue;
            }
            BigDecimal remainingOutput = nz(mo.getPendingProductionQuantity());
            if (remainingOutput.compareTo(BigDecimal.ZERO) > 0) {
                scheduledMoSupply.merge(mo.getProduct().getId(), remainingOutput, BigDecimal::add);
            }
            LocalDate start = mo.getPlannedStartDate() != null ? mo.getPlannedStartDate() : mo.getOrderDate();
            for (ProductionOrderItem line : mo.getItems()) {
                BigDecimal unissued = nz(line.getRequiredQuantity()).subtract(nz(line.getIssuedQuantity())).max(BigDecimal.ZERO);
                if (unissued.compareTo(BigDecimal.ZERO) > 0) {
                    Long matId = line.getMaterial().getId();
                    grossDemand.merge(matId, unissued, BigDecimal::add);
                    mergeEarliestDate(earliestReqDate, matId, start != null ? start : today);
                }
            }
        }

        // 2. Open PO scheduled receipts + preferred supplier lookup
        Map<Long, BigDecimal> onOrderPoSupply = new HashMap<>();
        Map<Long, Supplier> lastSupplierByItem = new HashMap<>();
        List<PurchaseOrder> allPos = purchaseOrderRepository.findByOrganizationIdAndStatusInOrderByCreatedAtDesc(
                orgId, List.of(PurchaseOrderStatus.DRAFT, PurchaseOrderStatus.ISSUED,
                        PurchaseOrderStatus.PARTIALLY_RECEIVED, PurchaseOrderStatus.COMPLETED));
        List<PurchaseOrder> openPos = allPos.stream()
                .filter(po -> po.getStatus() != PurchaseOrderStatus.COMPLETED)
                .toList();
        List<Long> openPoItemIds = openPos.stream()
                .flatMap(po -> po.getItems().stream().map(PurchaseOrderItem::getId))
                .toList();
        Map<Long, BigDecimal> receivedByPoLine = new HashMap<>();
        if (!openPoItemIds.isEmpty()) {
            for (Object[] row : goodsReceiptItemRepository.sumPostedReceivedQuantityByPoItemIds(openPoItemIds)) {
                receivedByPoLine.put((Long) row[0], nz((BigDecimal) row[1]));
            }
        }
        for (PurchaseOrder po : allPos) {
            for (PurchaseOrderItem line : po.getItems()) {
                lastSupplierByItem.putIfAbsent(line.getItem().getId(), po.getSupplier());
                if (po.getStatus() != PurchaseOrderStatus.COMPLETED) {
                    BigDecimal pending = nz(line.getQuantity()).subtract(receivedByPoLine.getOrDefault(line.getId(), BigDecimal.ZERO));
                    if (pending.compareTo(BigDecimal.ZERO) > 0) {
                        onOrderPoSupply.merge(line.getItem().getId(), pending, BigDecimal::add);
                    }
                }
            }
        }
        Supplier fallbackSupplier = supplierRepository.findFirstByOrganizationIdAndActiveTrueOrderByIdAsc(orgId).orElse(null);

        // 3. Topological sort (top-level assemblies -> sub-assemblies -> raw materials)
        List<Long> topoOrder = computeTopologicalItemOrder(itemById.keySet(), bomByProductId);

        int nextRunNum = mrpRunRepository.findMaxRunNumberByOrganizationId(orgId) + 1;
        MrpRun run = MrpRun.builder()
                .organization(org)
                .runNumber(String.format("%s%03d", MRP_PREFIX, nextRunNum))
                .runDate(LocalDateTime.now())
                .horizonDays(horizonDays)
                .status(MrpRunStatus.COMPLETED)
                .triggeredBy(triggeredBy)
                .build();

        int evaluatedCount = 0;
        int buyCount = 0;
        int makeCount = 0;

        for (Long itemId : topoOrder) {
            Item item = itemById.get(itemId);
            if (item == null) continue;

            BigDecimal gross = grossDemand.getOrDefault(itemId, BigDecimal.ZERO);
            BigDecimal safety = nz(item.getSafetyStock());
            if (gross.compareTo(BigDecimal.ZERO) <= 0 && safety.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }
            evaluatedCount++;

            BigDecimal available = stockAvailabilityService.getAvailableAcrossOrg(orgId, itemId);
            BigDecimal reserved = stockAvailabilityService.getReservedAcrossOrg(orgId, itemId);
            BigDecimal usableStock = available.add(reserved);

            Bom activeBom = bomByProductId.get(itemId);
            BigDecimal onOrder = activeBom != null
                    ? scheduledMoSupply.getOrDefault(itemId, BigDecimal.ZERO)
                    : onOrderPoSupply.getOrDefault(itemId, BigDecimal.ZERO);

            BigDecimal netShortage = gross.add(safety)
                    .subtract(usableStock)
                    .subtract(onOrder)
                    .max(BigDecimal.ZERO)
                    .setScale(3, RoundingMode.HALF_UP);

            if (netShortage.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }

            LocalDate reqBy = earliestReqDate.getOrDefault(itemId, today);
            int leadDays = item.getLeadTimeDays() != null ? item.getLeadTimeDays() : 0;
            LocalDate orderDate = reqBy.minusDays(leadDays);

            if (activeBom != null) {
                if (!activeBom.isPhantom()) {
                    makeCount++;
                    run.addSuggestion(MrpSuggestion.builder()
                            .organization(org)
                            .item(item)
                            .suggestionType(MrpSuggestionType.PRODUCTION_ORDER)
                            .grossReqQty(gross.setScale(3, RoundingMode.HALF_UP))
                            .onHandQty(usableStock.setScale(3, RoundingMode.HALF_UP))
                            .reservedQty(reserved.setScale(3, RoundingMode.HALF_UP))
                            .onOrderQty(onOrder.setScale(3, RoundingMode.HALF_UP))
                            .safetyStockQty(safety.setScale(3, RoundingMode.HALF_UP))
                            .netShortageQty(netShortage)
                            .requiredByDate(reqBy)
                            .suggestedOrderDate(orderDate)
                            .status(MrpSuggestionStatus.OPEN)
                            .build());
                }

                // Explode 1 level down with yield factor so child components net ALL parent demand
                BigDecimal bomOut = activeBom.getOutputQuantity() != null && activeBom.getOutputQuantity().compareTo(BigDecimal.ZERO) > 0
                        ? activeBom.getOutputQuantity()
                        : BigDecimal.ONE;
                BigDecimal yieldPct = activeBom.getExpectedYieldPercent() != null && activeBom.getExpectedYieldPercent().compareTo(BigDecimal.ZERO) > 0
                        ? activeBom.getExpectedYieldPercent()
                        : HUNDRED;
                BigDecimal effectiveOutput = netShortage.multiply(HUNDRED).divide(yieldPct, 8, RoundingMode.HALF_UP);

                for (BomItem bomItem : activeBom.getItems()) {
                    BigDecimal childNeed = effectiveOutput
                            .divide(bomOut, 8, RoundingMode.HALF_UP)
                            .multiply(bomItem.getQuantity())
                            .setScale(3, RoundingMode.HALF_UP);
                    if (childNeed.compareTo(BigDecimal.ZERO) > 0) {
                        Long childId = bomItem.getMaterial().getId();
                        grossDemand.merge(childId, childNeed, BigDecimal::add);
                        mergeEarliestDate(earliestReqDate, childId, orderDate);
                    }
                }
            } else {
                buyCount++;
                Supplier prefSupplier = lastSupplierByItem.getOrDefault(itemId, fallbackSupplier);
                run.addSuggestion(MrpSuggestion.builder()
                        .organization(org)
                        .item(item)
                        .suggestionType(MrpSuggestionType.PURCHASE_ORDER)
                        .grossReqQty(gross.setScale(3, RoundingMode.HALF_UP))
                        .onHandQty(usableStock.setScale(3, RoundingMode.HALF_UP))
                        .reservedQty(reserved.setScale(3, RoundingMode.HALF_UP))
                        .onOrderQty(onOrder.setScale(3, RoundingMode.HALF_UP))
                        .safetyStockQty(safety.setScale(3, RoundingMode.HALF_UP))
                        .netShortageQty(netShortage)
                        .requiredByDate(reqBy)
                        .suggestedOrderDate(orderDate)
                        .preferredSupplier(prefSupplier)
                        .status(MrpSuggestionStatus.OPEN)
                        .build());
            }
        }

        run.setTotalItemsEvaluated(evaluatedCount);
        run.setPurchaseSuggestionsCount(buyCount);
        run.setProductionSuggestionsCount(makeCount);
        MrpRun saved = mrpRunRepository.save(run);
        log.info("Executed MRP Run {} (horizon={}d): {} buy, {} make suggestions",
                saved.getRunNumber(), horizonDays, buyCount, makeCount);
        return mapToResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<MrpRunResponse> listRuns(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        return mrpRunRepository.findByOrganizationIdOrderByIdDesc(orgId).stream()
                .map(r -> new MrpRunResponse(
                        r.getId(),
                        r.getRunNumber(),
                        r.getRunDate(),
                        r.getHorizonDays(),
                        r.getStatus(),
                        r.getTriggeredBy(),
                        r.getTotalItemsEvaluated(),
                        r.getPurchaseSuggestionsCount(),
                        r.getProductionSuggestionsCount(),
                        List.of()))
                .toList();
    }

    @Transactional(readOnly = true)
    public MrpRunResponse getRunById(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        MrpRun run = mrpRunRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("MRP run not found with id: " + id));
        return mapToResponse(run);
    }

    @Transactional
    public List<PurchaseOrderResponse> convertSuggestionsToPurchaseOrders(
            Long orgId, List<ConvertMrpPoLineRequest> lines) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        if (lines == null || lines.isEmpty()) {
            throw new IllegalArgumentException("At least one MRP suggestion must be selected.");
        }

        Warehouse defaultWh = warehouseRepository.findFirstByOrganizationIdAndActiveTrueOrderByIdAsc(orgId)
                .orElseThrow(() -> new IllegalStateException("No active warehouse configured."));
        Supplier defaultSup = supplierRepository.findFirstByOrganizationIdAndActiveTrueOrderByIdAsc(orgId).orElse(null);

        record PoGroupKey(Long supplierId, Long warehouseId) {}
        record ResolvedLine(MrpSuggestion suggestion, BigDecimal qty, BigDecimal price) {}
        Map<PoGroupKey, List<ResolvedLine>> grouped = new LinkedHashMap<>();

        for (ConvertMrpPoLineRequest req : lines) {
            MrpSuggestion sug = mrpSuggestionRepository.findByIdAndOrganizationId(req.suggestionId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("MRP suggestion not found: " + req.suggestionId()));
            if (sug.getStatus() != MrpSuggestionStatus.OPEN) {
                throw new IllegalStateException("MRP suggestion " + sug.getId() + " is already " + sug.getStatus());
            }
            if (sug.getSuggestionType() != MrpSuggestionType.PURCHASE_ORDER) {
                throw new IllegalArgumentException("Suggestion " + sug.getId() + " is not a purchase requirement.");
            }
            Long supplierId = req.supplierId() != null
                    ? req.supplierId()
                    : (sug.getPreferredSupplier() != null ? sug.getPreferredSupplier().getId()
                            : (defaultSup != null ? defaultSup.getId() : null));
            if (supplierId == null) {
                throw new IllegalStateException("No supplier available for item " + sug.getItem().getName());
            }
            Long whId = req.receivingWarehouseId() != null ? req.receivingWarehouseId() : defaultWh.getId();
            BigDecimal qty = (req.quantity() != null && req.quantity().compareTo(BigDecimal.ZERO) > 0)
                    ? req.quantity()
                    : sug.getNetShortageQty();
            BigDecimal price = req.unitPrice() != null
                    ? req.unitPrice()
                    : inventoryValuationService.getCurrentWeightedUnitCost(orgId, sug.getItem().getId(), whId);
            if (price == null || price.compareTo(BigDecimal.ZERO) < 0) {
                price = BigDecimal.ZERO;
            }
            grouped.computeIfAbsent(new PoGroupKey(supplierId, whId), k -> new ArrayList<>())
                    .add(new ResolvedLine(sug, qty.setScale(3, RoundingMode.HALF_UP), price.setScale(2, RoundingMode.HALF_UP)));
        }

        List<PurchaseOrderResponse> createdPos = new ArrayList<>();
        for (Map.Entry<PoGroupKey, List<ResolvedLine>> entry : grouped.entrySet()) {
            PoGroupKey key = entry.getKey();
            List<ResolvedLine> groupLines = entry.getValue();
            LocalDate earliestDelivery = groupLines.stream()
                    .map(l -> l.suggestion().getRequiredByDate())
                    .min(LocalDate::compareTo)
                    .orElse(LocalDate.now());

            List<PurchaseOrderItemRequest> poItems = groupLines.stream()
                    .map(l -> new PurchaseOrderItemRequest(
                            l.suggestion().getItem().getId(),
                            l.qty(),
                            l.price()
                    ))
                    .toList();

            PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(orgId, new CreatePurchaseOrderRequest(
                    null,
                    key.supplierId(),
                    key.warehouseId(),
                    LocalDate.now(),
                    earliestDelivery,
                    "Generated from MRP Run " + groupLines.get(0).suggestion().getMrpRun().getRunNumber(),
                    PurchaseOrderStatus.DRAFT,
                    poItems
            ));
            createdPos.add(po);

            for (ResolvedLine rl : groupLines) {
                MrpSuggestion sug = rl.suggestion();
                sug.setStatus(MrpSuggestionStatus.CONVERTED);
                sug.setConvertedRefId(po.id());
                sug.setConvertedRefNumber(po.poNumber());
                mrpSuggestionRepository.save(sug);
            }
        }
        return createdPos;
    }

    @Transactional
    public List<ProductionOrderResponse> convertSuggestionsToProductionOrders(
            Long orgId, List<ConvertMrpMoLineRequest> lines) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        if (lines == null || lines.isEmpty()) {
            throw new IllegalArgumentException("At least one MRP suggestion must be selected.");
        }

        Warehouse defaultWh = warehouseRepository.findFirstByOrganizationIdAndActiveTrueOrderByIdAsc(orgId)
                .orElseThrow(() -> new IllegalStateException("No active warehouse configured."));

        List<ProductionOrderResponse> createdMos = new ArrayList<>();
        for (ConvertMrpMoLineRequest req : lines) {
            MrpSuggestion sug = mrpSuggestionRepository.findByIdAndOrganizationId(req.suggestionId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("MRP suggestion not found: " + req.suggestionId()));
            if (sug.getStatus() != MrpSuggestionStatus.OPEN) {
                throw new IllegalStateException("MRP suggestion " + sug.getId() + " is already " + sug.getStatus());
            }
            if (sug.getSuggestionType() != MrpSuggestionType.PRODUCTION_ORDER) {
                throw new IllegalArgumentException("Suggestion " + sug.getId() + " is not a production requirement.");
            }
            BigDecimal qty = (req.quantity() != null && req.quantity().compareTo(BigDecimal.ZERO) > 0)
                    ? req.quantity()
                    : sug.getNetShortageQty();
            Long srcWhId = req.sourceWarehouseId() != null ? req.sourceWarehouseId() : defaultWh.getId();
            Long fgWhId = req.finishedGoodsWarehouseId() != null ? req.finishedGoodsWarehouseId() : defaultWh.getId();

            ProductionOrderResponse mo = productionOrderService.createProductionOrder(orgId, CreateProductionOrderRequest.builder()
                    .orderDate(LocalDate.now())
                    .productId(sug.getItem().getId())
                    .productionQuantity(qty.setScale(4, RoundingMode.HALF_UP))
                    .plannedStartDate(sug.getSuggestedOrderDate())
                    .plannedEndDate(sug.getRequiredByDate())
                    .sourceWarehouseId(srcWhId)
                    .finishedGoodsWarehouseId(fgWhId)
                    .notes("Planned MO from MRP Run " + sug.getMrpRun().getRunNumber())
                    .releaseImmediately(false)
                    .build());
            createdMos.add(mo);

            sug.setStatus(MrpSuggestionStatus.CONVERTED);
            sug.setConvertedRefId(mo.getId());
            sug.setConvertedRefNumber(mo.getOrderNumber());
            mrpSuggestionRepository.save(sug);
        }
        return createdMos;
    }

    @Transactional
    public MrpSuggestionResponse dismissSuggestion(Long orgId, Long suggestionId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        MrpSuggestion sug = mrpSuggestionRepository.findByIdAndOrganizationId(suggestionId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("MRP suggestion not found: " + suggestionId));
        if (sug.getStatus() != MrpSuggestionStatus.OPEN) {
            throw new IllegalStateException("Only OPEN MRP suggestions can be dismissed.");
        }
        sug.setStatus(MrpSuggestionStatus.DISMISSED);
        return mapSuggestion(mrpSuggestionRepository.save(sug));
    }

    private List<Long> computeTopologicalItemOrder(Set<Long> allItemIds, Map<Long, Bom> bomByProductId) {
        Map<Long, Integer> inDegree = new LinkedHashMap<>();
        Map<Long, List<Long>> childrenByParent = new HashMap<>();
        for (Long id : allItemIds) {
            inDegree.put(id, 0);
        }
        for (Map.Entry<Long, Bom> entry : bomByProductId.entrySet()) {
            Long parentId = entry.getKey();
            List<Long> children = new ArrayList<>();
            for (BomItem bi : entry.getValue().getItems()) {
                Long childId = bi.getMaterial().getId();
                if (!childId.equals(parentId) && inDegree.containsKey(childId)) {
                    children.add(childId);
                    inDegree.merge(childId, 1, Integer::sum);
                }
            }
            childrenByParent.put(parentId, children);
        }

        Deque<Long> queue = new ArrayDeque<>();
        for (Map.Entry<Long, Integer> e : inDegree.entrySet()) {
            if (e.getValue() == 0) {
                queue.add(e.getKey());
            }
        }

        List<Long> ordered = new ArrayList<>(allItemIds.size());
        Set<Long> visited = new HashSet<>();
        while (!queue.isEmpty()) {
            Long cur = queue.poll();
            if (!visited.add(cur)) continue;
            ordered.add(cur);
            for (Long child : childrenByParent.getOrDefault(cur, List.of())) {
                int rem = inDegree.get(child) - 1;
                inDegree.put(child, rem);
                if (rem <= 0) {
                    queue.add(child);
                }
            }
        }
        for (Long id : allItemIds) {
            if (visited.add(id)) {
                ordered.add(id);
            }
        }
        return ordered;
    }

    private static void mergeEarliestDate(Map<Long, LocalDate> map, Long itemId, LocalDate date) {
        if (date == null) return;
        map.merge(itemId, date, (a, b) -> a.isBefore(b) ? a : b);
    }

    private MrpRunResponse mapToResponse(MrpRun run) {
        List<MrpSuggestionResponse> suggestions = mrpSuggestionRepository
                .findByMrpRunIdOrderBySuggestionTypeAscSuggestedOrderDateAscIdAsc(run.getId())
                .stream()
                .map(this::mapSuggestion)
                .toList();
        return new MrpRunResponse(
                run.getId(),
                run.getRunNumber(),
                run.getRunDate(),
                run.getHorizonDays(),
                run.getStatus(),
                run.getTriggeredBy(),
                run.getTotalItemsEvaluated(),
                run.getPurchaseSuggestionsCount(),
                run.getProductionSuggestionsCount(),
                suggestions
        );
    }

    private MrpSuggestionResponse mapSuggestion(MrpSuggestion s) {
        return new MrpSuggestionResponse(
                s.getId(),
                s.getItem().getId(),
                s.getItem().getItemCode(),
                s.getItem().getName(),
                s.getItem().getUnitOfMeasure(),
                s.getSuggestionType(),
                s.getGrossReqQty(),
                s.getOnHandQty(),
                s.getReservedQty(),
                s.getOnOrderQty(),
                s.getSafetyStockQty(),
                s.getNetShortageQty(),
                s.getRequiredByDate(),
                s.getSuggestedOrderDate(),
                s.getPreferredSupplier() != null ? s.getPreferredSupplier().getId() : null,
                s.getPreferredSupplier() != null ? s.getPreferredSupplier().getName() : null,
                s.getItem().getLeadTimeDays(),
                s.getStatus(),
                s.getConvertedRefId(),
                s.getConvertedRefNumber()
        );
    }

    private static BigDecimal nz(BigDecimal val) {
        return val != null ? val : BigDecimal.ZERO;
    }
}
