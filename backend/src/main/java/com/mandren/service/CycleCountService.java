package com.mandren.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateStockAdjustmentRequest;
import com.mandren.dto.request.GenerateCycleCountRequest;
import com.mandren.dto.request.StockAdjustmentItemRequest;
import com.mandren.dto.request.UpdateCycleCountItemsRequest;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
public class CycleCountService {

    private final CycleCountRepository cycleCountRepository;
    private final WarehouseRepository warehouseRepository;
    private final WarehouseBinRepository binRepository;
    private final ItemRepository itemRepository;
    private final OrganizationRepository organizationRepository;
    private final StockMovementRepository stockMovementRepository;
    private final StockAdjustmentRepository stockAdjustmentRepository;
    private final InventoryValuationService inventoryValuationService;
    private final StockAdjustmentService stockAdjustmentService;
    private final WarehouseBinService warehouseBinService;

    @Transactional(readOnly = true)
    public List<CycleCountResponse> listCycleCounts(Long orgId, CycleCountStatus status) {
        requireOrg(orgId);
        List<CycleCount> rows = status != null
                ? cycleCountRepository.findByOrganizationIdAndStatusOrderByCountDateDescIdDesc(orgId, status)
                : cycleCountRepository.findByOrganizationIdOrderByCountDateDescIdDesc(orgId);
        return rows.stream().map(this::mapToResponse).toList();
    }

    @Transactional(readOnly = true)
    public CycleCountResponse getCycleCount(Long orgId, Long id) {
        requireOrg(orgId);
        CycleCount cc = cycleCountRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Cycle count not found with id: " + id));
        return mapToResponse(cc);
    }

    /**
     * Computes live ABC Pareto classification across stocked items (Class A: top 80% inventory value,
     * Class B: next 15%, Class C: bottom 5% or zero-value items).
     */
    @Transactional(readOnly = true)
    public List<AbcClassificationRowResponse> getAbcClassification(Long orgId, Long warehouseId) {
        requireOrg(orgId);
        InventoryValuationReportResponse report = inventoryValuationService.getValuationReport(orgId, warehouseId, null, null);
        List<InventoryValuationRowResponse> sorted = report.items().stream()
                .sorted(Comparator.comparing(InventoryValuationRowResponse::totalValue).reversed()
                        .thenComparing(InventoryValuationRowResponse::itemCode))
                .toList();

        BigDecimal totalValue = report.totalValuation();
        BigDecimal running = BigDecimal.ZERO;
        List<AbcClassificationRowResponse> result = new ArrayList<>(sorted.size());

        for (InventoryValuationRowResponse row : sorted) {
            running = running.add(row.totalValue());
            BigDecimal share = totalValue.compareTo(BigDecimal.ZERO) > 0
                    ? running.multiply(new BigDecimal("100")).divide(totalValue, 2, RoundingMode.HALF_UP)
                    : new BigDecimal("100.00");

            // Prior cumulative share determines class so the first large item pushing over 80% stays Class A.
            BigDecimal priorShare = totalValue.compareTo(BigDecimal.ZERO) > 0
                    ? running.subtract(row.totalValue()).multiply(new BigDecimal("100"))
                            .divide(totalValue, 2, RoundingMode.HALF_UP)
                    : new BigDecimal("100.00");

            String abc;
            if (row.totalValue().compareTo(BigDecimal.ZERO) <= 0) {
                abc = "C";
            } else if (priorShare.compareTo(new BigDecimal("80.00")) < 0) {
                abc = "A";
            } else if (priorShare.compareTo(new BigDecimal("95.00")) < 0) {
                abc = "B";
            } else {
                abc = "C";
            }

            result.add(new AbcClassificationRowResponse(
                    row.itemId(),
                    row.itemCode(),
                    row.itemName(),
                    row.unitOfMeasure(),
                    row.warehouseId(),
                    row.warehouseName(),
                    row.quantityOnHand(),
                    row.totalValue(),
                    share,
                    abc
            ));
        }
        return result;
    }

    @Transactional
    public CycleCountResponse generateCycleCount(Long orgId, GenerateCycleCountRequest request) {
        requireOrg(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        Warehouse wh = warehouseRepository.findByIdAndOrganizationId(request.warehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + request.warehouseId()));
        if (!wh.isActive()) {
            throw new IllegalArgumentException("Cannot generate cycle count for inactive warehouse: " + wh.getName());
        }

        WarehouseBin targetBin = warehouseBinService.resolveBin(orgId, wh.getId(), request.binId());
        String zoneFilter = (request.zone() != null && !request.zone().isBlank())
                ? request.zone().trim().toUpperCase(Locale.ROOT)
                : null;
        String abcFilter = (request.abcClass() != null && !request.abcClass().isBlank()
                && !"ALL".equalsIgnoreCase(request.abcClass().trim()))
                ? request.abcClass().trim().toUpperCase(Locale.ROOT)
                : "ALL";

        // Compute ABC map per itemId in this warehouse
        List<AbcClassificationRowResponse> abcRows = getAbcClassification(orgId, wh.getId());
        Map<Long, String> abcByItemId = new HashMap<>();
        for (AbcClassificationRowResponse r : abcRows) {
            abcByItemId.putIfAbsent(r.itemId(), r.abcClass());
        }

        CycleCount cc = CycleCount.builder()
                .organization(org)
                .countNumber(nextCountNumber(orgId))
                .warehouse(wh)
                .zone(zoneFilter)
                .abcClass(abcFilter)
                .countDate(request.countDate() != null ? request.countDate() : LocalDate.now())
                .status(CycleCountStatus.DRAFT)
                .notes(request.notes() != null ? request.notes().trim() : null)
                .build();

        // Gather bin-level balances first when scoped to a bin/zone or when bin balances exist
        List<BinStockBalanceResponse> binBalances = warehouseBinService.getBinBalances(
                orgId, wh.getId(), targetBin != null ? targetBin.getId() : null, zoneFilter);

        if (!binBalances.isEmpty()) {
            for (BinStockBalanceResponse bal : binBalances) {
                String itemAbc = abcByItemId.getOrDefault(bal.itemId(), "C");
                if (!"ALL".equals(abcFilter) && !itemAbc.equals(abcFilter)) continue;

                Item item = itemRepository.findByIdAndOrganizationId(bal.itemId(), orgId).orElse(null);
                WarehouseBin bin = binRepository.findByIdAndOrganizationId(bal.binId(), orgId).orElse(null);
                if (item == null || !item.isActive()) continue;

                BigDecimal avgCost = inventoryValuationService.getCurrentWeightedUnitCost(orgId, item.getId(), wh.getId());
                cc.addItem(CycleCountItem.builder()
                        .item(item)
                        .bin(bin)
                        .abcClass(itemAbc)
                        .systemQty(bal.quantityOnHand().setScale(3, RoundingMode.HALF_UP))
                        .varianceQty(BigDecimal.ZERO)
                        .unitOfMeasure(item.getUnitOfMeasure())
                        .unitCostSnapshot(avgCost)
                        .build());
            }
        } else if (targetBin == null && zoneFilter == null) {
            // Fall back to warehouse-level active items with stock or in valuation rows
            Set<Long> addedItemIds = new HashSet<>();
            for (AbcClassificationRowResponse r : abcRows) {
                if (!"ALL".equals(abcFilter) && !r.abcClass().equals(abcFilter)) continue;
                Item item = itemRepository.findByIdAndOrganizationId(r.itemId(), orgId).orElse(null);
                if (item == null || !item.isActive()) continue;
                BigDecimal sysQty = stockMovementRepository.getCurrentStockForItemAndWarehouse(orgId, item.getId(), wh.getId());
                if (sysQty == null) sysQty = BigDecimal.ZERO;
                if (sysQty.compareTo(BigDecimal.ZERO) == 0) continue;
                BigDecimal avgCost = inventoryValuationService.getCurrentWeightedUnitCost(orgId, item.getId(), wh.getId());
                cc.addItem(CycleCountItem.builder()
                        .item(item)
                        .abcClass(r.abcClass())
                        .systemQty(sysQty.setScale(3, RoundingMode.HALF_UP))
                        .varianceQty(BigDecimal.ZERO)
                        .unitOfMeasure(item.getUnitOfMeasure())
                        .unitCostSnapshot(avgCost)
                        .build());
                addedItemIds.add(item.getId());
            }
            // Include items with non-zero movements even if open valuation layers were missing/zero-cost
            if ("ALL".equals(abcFilter) || "C".equals(abcFilter)) {
                for (Item item : itemRepository.findByOrganizationIdAndActiveTrue(orgId)) {
                    if (addedItemIds.contains(item.getId())) continue;
                    BigDecimal sysQty = stockMovementRepository.getCurrentStockForItemAndWarehouse(orgId, item.getId(), wh.getId());
                    if (sysQty != null && sysQty.compareTo(BigDecimal.ZERO) != 0) {
                        BigDecimal avgCost = inventoryValuationService.getCurrentWeightedUnitCost(orgId, item.getId(), wh.getId());
                        cc.addItem(CycleCountItem.builder()
                                .item(item)
                                .abcClass("C")
                                .systemQty(sysQty.setScale(3, RoundingMode.HALF_UP))
                                .varianceQty(BigDecimal.ZERO)
                                .unitOfMeasure(item.getUnitOfMeasure())
                                .unitCostSnapshot(avgCost)
                                .build());
                    }
                }
            }
        }

        if (cc.getItems().isEmpty()) {
            throw new IllegalArgumentException(
                    "No stocked items matched the selected warehouse / zone / ABC filter for cycle count generation.");
        }

        return mapToResponse(cycleCountRepository.save(cc));
    }

    @Transactional
    public CycleCountResponse saveCounts(Long orgId, Long id, UpdateCycleCountItemsRequest request) {
        requireOrg(orgId);
        CycleCount cc = cycleCountRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Cycle count not found with id: " + id));
        if (cc.getStatus() == CycleCountStatus.POSTED || cc.getStatus() == CycleCountStatus.CANCELLED) {
            throw new IllegalStateException("Cannot edit counts for cycle count in status: " + cc.getStatus());
        }

        Map<Long, CycleCountItem> byId = new HashMap<>();
        for (CycleCountItem line : cc.getItems()) {
            byId.put(line.getId(), line);
        }

        for (UpdateCycleCountItemsRequest.ItemCountEntry entry : request.items()) {
            CycleCountItem line = byId.get(entry.cycleCountItemId());
            if (line == null) {
                throw new IllegalArgumentException("Invalid cycle count item id: " + entry.cycleCountItemId());
            }
            if (entry.countedQty() != null) {
                if (entry.countedQty().compareTo(BigDecimal.ZERO) < 0) {
                    throw new IllegalArgumentException("Counted quantity cannot be negative.");
                }
                line.setCountedQty(entry.countedQty().setScale(3, RoundingMode.HALF_UP));
                line.setVarianceQty(line.getCountedQty().subtract(line.getSystemQty()).setScale(3, RoundingMode.HALF_UP));
            }
            if (entry.notes() != null) {
                line.setNotes(entry.notes().trim());
            }
        }

        if (request.notes() != null) {
            cc.setNotes(request.notes().trim());
        }
        if (cc.getStatus() == CycleCountStatus.DRAFT) {
            cc.setStatus(CycleCountStatus.IN_PROGRESS);
        }

        return mapToResponse(cycleCountRepository.save(cc));
    }

    @Transactional
    public CycleCountResponse submitForApproval(Long orgId, Long id) {
        requireOrg(orgId);
        CycleCount cc = cycleCountRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Cycle count not found with id: " + id));
        if (cc.getStatus() != CycleCountStatus.DRAFT && cc.getStatus() != CycleCountStatus.IN_PROGRESS) {
            throw new IllegalStateException("Only Draft or In-Progress cycle counts can be submitted for approval.");
        }
        for (CycleCountItem line : cc.getItems()) {
            if (line.getCountedQty() == null) {
                throw new IllegalArgumentException(
                        "Physical count must be entered for item '" + line.getItem().getName() + "' before submitting.");
            }
        }
        cc.setStatus(CycleCountStatus.PENDING_APPROVAL);
        return mapToResponse(cycleCountRepository.save(cc));
    }

    @Transactional
    public CycleCountResponse approveAndPost(Long orgId, Long id, String approverEmail) {
        requireOrg(orgId);
        CycleCount cc = cycleCountRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Cycle count not found with id: " + id));
        if (cc.getStatus() == CycleCountStatus.POSTED) {
            throw new IllegalStateException("Cycle count is already posted.");
        }
        if (cc.getStatus() == CycleCountStatus.CANCELLED) {
            throw new IllegalStateException("Cancelled cycle count cannot be posted.");
        }

        for (CycleCountItem line : cc.getItems()) {
            if (line.getCountedQty() == null) {
                throw new IllegalArgumentException(
                        "Physical count must be entered for item '" + line.getItem().getName() + "' before approval.");
            }
        }

        // Aggregate per item (or per item+bin when bins are tracked) and collect non-zero variances.
        // StockAdjustmentService requires distinct items per adjustment document; if multiple bins exist for the
        // same item inside one cycle count, post a separate StockAdjustment for bin variances or sum if no bins.
        List<CycleCountItem> varianceLines = cc.getItems().stream()
                .filter(l -> l.getVarianceQty() != null && l.getVarianceQty().compareTo(BigDecimal.ZERO) != 0)
                .toList();

        if (!varianceLines.isEmpty()) {
            // Group non-zero variance lines so each StockAdjustment has distinct items (supporting multi-bin items safely)
            Map<Long, List<StockAdjustmentItemRequest>> groupedByBinKey = new LinkedHashMap<>();
            for (CycleCountItem line : varianceLines) {
                // Recompute current warehouse or bin physical target cleanly relative to live system balance
                BigDecimal currentSys = line.getBin() != null
                        ? stockMovementRepository.getCurrentStockForItemWarehouseAndBin(
                                orgId, line.getItem().getId(), cc.getWarehouse().getId(), line.getBin().getId())
                        : stockMovementRepository.getCurrentStockForItemAndWarehouse(
                                orgId, line.getItem().getId(), cc.getWarehouse().getId());
                if (currentSys == null) currentSys = BigDecimal.ZERO;
                BigDecimal targetPhysical = currentSys.add(line.getVarianceQty());
                if (targetPhysical.compareTo(BigDecimal.ZERO) < 0) {
                    targetPhysical = BigDecimal.ZERO;
                }
                Long binKey = line.getBin() != null ? line.getBin().getId() : 0L;
                groupedByBinKey.computeIfAbsent(binKey, k -> new ArrayList<>())
                        .add(new StockAdjustmentItemRequest(
                                line.getItem().getId(),
                                targetPhysical,
                                currentSys,
                                line.getBin() != null ? line.getBin().getId() : null));
            }

            StockAdjustment lastAdj = null;
            for (List<StockAdjustmentItemRequest> reqItems : groupedByBinKey.values()) {
                CreateStockAdjustmentRequest adjReq = CreateStockAdjustmentRequest.builder()
                        .warehouseId(cc.getWarehouse().getId())
                        .adjustmentDate(cc.getCountDate())
                        .reason("Cycle Count Reconciliation (" + cc.getCountNumber() + ")")
                        .notes("Auto-posted from ABC cycle count " + cc.getCountNumber())
                        .postImmediately(true)
                        .items(reqItems)
                        .build();
                StockAdjustmentResponse adjResp = stockAdjustmentService.createStockAdjustment(orgId, adjReq);
                lastAdj = stockAdjustmentRepository.findByIdAndOrganizationId(adjResp.getId(), orgId).orElse(null);
            }
            cc.setPostedAdjustment(lastAdj);
        }

        cc.setStatus(CycleCountStatus.POSTED);
        cc.setApprovedBy(approverEmail);
        return mapToResponse(cycleCountRepository.save(cc));
    }

    private String nextCountNumber(Long orgId) {
        String next = cycleCountRepository
                .findTopByOrganizationIdAndCountNumberStartingWithOrderByIdDesc(orgId, "CC-")
                .map(c -> {
                    String numPart = c.getCountNumber().replace("CC-", "");
                    try {
                        return String.format("CC-%03d", Integer.parseInt(numPart) + 1);
                    } catch (NumberFormatException e) {
                        return "CC-001";
                    }
                })
                .orElse("CC-001");
        while (cycleCountRepository.existsByOrganizationIdAndCountNumber(orgId, next)) {
            int n = Integer.parseInt(next.replace("CC-", "")) + 1;
            next = String.format("CC-%03d", n);
        }
        return next;
    }

    private CycleCountResponse mapToResponse(CycleCount cc) {
        List<CycleCountResponse.CycleCountItemResponse> lines = cc.getItems().stream()
                .map(l -> {
                    BigDecimal varQty = l.getVarianceQty() != null ? l.getVarianceQty() : BigDecimal.ZERO;
                    BigDecimal cost = l.getUnitCostSnapshot() != null ? l.getUnitCostSnapshot() : BigDecimal.ZERO;
                    BigDecimal varVal = varQty.multiply(cost).setScale(2, RoundingMode.HALF_UP);
                    WarehouseBin b = l.getBin();
                    return new CycleCountResponse.CycleCountItemResponse(
                            l.getId(),
                            l.getItem().getId(),
                            l.getItem().getItemCode(),
                            l.getItem().getName(),
                            l.getUnitOfMeasure(),
                            b != null ? b.getId() : null,
                            b != null ? b.getZone() : null,
                            b != null ? b.getRack() : null,
                            b != null ? b.getBinCode() : null,
                            l.getAbcClass(),
                            l.getSystemQty(),
                            l.getCountedQty(),
                            varQty,
                            cost,
                            varVal,
                            l.getNotes()
                    );
                })
                .toList();

        int varianceCount = (int) lines.stream()
                .filter(l -> l.varianceQty().compareTo(BigDecimal.ZERO) != 0)
                .count();
        BigDecimal totalVarianceValue = lines.stream()
                .map(CycleCountResponse.CycleCountItemResponse::varianceValue)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        return new CycleCountResponse(
                cc.getId(),
                cc.getCountNumber(),
                cc.getWarehouse().getId(),
                cc.getWarehouse().getWarehouseCode(),
                cc.getWarehouse().getName(),
                cc.getZone(),
                cc.getAbcClass(),
                cc.getCountDate(),
                cc.getStatus(),
                cc.getNotes(),
                cc.getApprovedBy(),
                cc.getPostedAdjustment() != null ? cc.getPostedAdjustment().getId() : null,
                cc.getPostedAdjustment() != null ? cc.getPostedAdjustment().getAdjustmentNumber() : null,
                lines.size(),
                varianceCount,
                totalVarianceValue,
                cc.getCreatedAt(),
                lines
        );
    }

    private static void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }
}
