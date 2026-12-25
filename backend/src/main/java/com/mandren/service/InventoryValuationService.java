package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.response.InventoryValuationReportResponse;
import com.mandren.dto.response.InventoryValuationRowResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.StockMovementRepository;
import com.mandren.repository.StockValuationLayerRepository;
import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Perpetual Inventory Valuation Ledger & COGS engine supporting FIFO and Weighted Average cost layers.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class InventoryValuationService {

    private final StockValuationLayerRepository layerRepository;
    private final StockMovementRepository stockMovementRepository;
    private final OrganizationRepository organizationRepository;
    private final AccountingPostingService accountingPostingService;

    public ValuationMethod resolveMethod(Organization org, Item item) {
        if (item != null && item.getValuationMethod() != null) {
            return item.getValuationMethod();
        }
        if (org != null && org.getValuationMethod() != null) {
            return org.getValuationMethod();
        }
        return ValuationMethod.FIFO;
    }

    /** Records an inbound valued stock movement and creates an open StockValuationLayer. */
    @Transactional
    public StockMovement recordInbound(StockMovement movement, BigDecimal unitCost) {
        BigDecimal qty = safePositive(movement.getQuantity());
        BigDecimal safeCost = (unitCost != null && unitCost.compareTo(BigDecimal.ZERO) >= 0
                ? unitCost
                : BigDecimal.ZERO).setScale(4, RoundingMode.HALF_UP);
        BigDecimal totalValue = qty.multiply(safeCost).setScale(2, RoundingMode.HALF_UP);

        movement.setUnitCost(safeCost);
        movement.setTotalValue(totalValue);
        StockMovement saved = stockMovementRepository.save(movement);

        if (qty.compareTo(BigDecimal.ZERO) > 0) {
            StockValuationLayer layer = StockValuationLayer.builder()
                    .organization(saved.getOrganization())
                    .item(saved.getItem())
                    .warehouse(saved.getWarehouse())
                    .lotCode(saved.getLotCode())
                    .sourceMovement(saved)
                    .receivedQty(qty.setScale(3, RoundingMode.HALF_UP))
                    .remainingQty(qty.setScale(3, RoundingMode.HALF_UP))
                    .unitCost(safeCost)
                    .receivedAt(LocalDateTime.now())
                    .build();
            layerRepository.save(layer);
        }
        accountingPostingService.postInventoryMovement(saved);
        return saved;
    }

    /** Re-values existing inbound movements and their StockValuationLayers (e.g., on MO completion/short-close). */
    @Transactional
    public void revalueInboundMovements(List<StockMovement> movements, BigDecimal newUnitCost) {
        if (movements == null || movements.isEmpty()) {
            return;
        }
        BigDecimal safeCost = (newUnitCost != null && newUnitCost.compareTo(BigDecimal.ZERO) >= 0
                ? newUnitCost
                : BigDecimal.ZERO).setScale(4, RoundingMode.HALF_UP);
        List<Long> movementIds = new ArrayList<>();
        for (StockMovement mv : movements) {
            BigDecimal qty = safePositive(mv.getQuantity());
            mv.setUnitCost(safeCost);
            mv.setTotalValue(qty.multiply(safeCost).setScale(2, RoundingMode.HALF_UP));
            if (mv.getId() != null) {
                movementIds.add(mv.getId());
            }
        }
        stockMovementRepository.saveAll(movements);

        if (!movementIds.isEmpty()) {
            List<StockValuationLayer> layers = layerRepository.findBySourceMovementIdIn(movementIds);
            for (StockValuationLayer layer : layers) {
                layer.setUnitCost(safeCost);
            }
            if (!layers.isEmpty()) {
                layerRepository.saveAll(layers);
            }
        }
    }

    /** Depletes open valuation layers (FIFO or WEIGHTED_AVG) and writes unitCost & totalValue (COGS) onto movement. */
    @Transactional
    public StockMovement recordOutbound(StockMovement movement) {
        BigDecimal qty = safePositive(movement.getQuantity());
        if (qty.compareTo(BigDecimal.ZERO) <= 0) {
            movement.setUnitCost(BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP));
            movement.setTotalValue(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
            return stockMovementRepository.save(movement);
        }

        Long orgId = movement.getOrganization().getId();
        Long itemId = movement.getItem().getId();
        Long warehouseId = movement.getWarehouse().getId();
        ValuationMethod method = resolveMethod(movement.getOrganization(), movement.getItem());

        List<StockValuationLayer> openLayers = layerRepository.findOpenLayersFifo(orgId, itemId, warehouseId);

        BigDecimal totalCogs;
        BigDecimal avgUnitCost;
        String resolvedLot = movement.getLotCode();

        if (method == ValuationMethod.WEIGHTED_AVG) {
            BigDecimal openQty = BigDecimal.ZERO;
            BigDecimal openValue = BigDecimal.ZERO;
            for (StockValuationLayer layer : openLayers) {
                openQty = openQty.add(layer.getRemainingQty());
                openValue = openValue.add(layer.getRemainingQty().multiply(layer.getUnitCost()));
                if ((resolvedLot == null || resolvedLot.isBlank()) && layer.getLotCode() != null && !layer.getLotCode().isBlank()) {
                    resolvedLot = layer.getLotCode();
                }
            }
            if (openQty.compareTo(BigDecimal.ZERO) > 0) {
                BigDecimal exactAvg = openValue.divide(openQty, 8, RoundingMode.HALF_UP);
                avgUnitCost = exactAvg.setScale(4, RoundingMode.HALF_UP);
                BigDecimal consumedQty = qty.min(openQty);
                totalCogs = consumedQty.compareTo(openQty) == 0
                        ? openValue.setScale(2, RoundingMode.HALF_UP)
                        : consumedQty.multiply(exactAvg).setScale(2, RoundingMode.HALF_UP);

                // Deplete oldest-first in quantity, then consolidate remaining qty to weighted average unit cost
                // so open layer value sum exactly equals (openValue - totalCogs).
                BigDecimal remainingTotalQty = openQty.subtract(consumedQty).setScale(3, RoundingMode.HALF_UP);
                for (int i = 0; i < openLayers.size(); i++) {
                    StockValuationLayer layer = openLayers.get(i);
                    if (i == openLayers.size() - 1 && remainingTotalQty.compareTo(BigDecimal.ZERO) > 0) {
                        layer.setRemainingQty(remainingTotalQty);
                        layer.setUnitCost(avgUnitCost);
                    } else {
                        layer.setRemainingQty(BigDecimal.ZERO.setScale(3, RoundingMode.HALF_UP));
                    }
                }
                layerRepository.saveAll(openLayers);
            } else {
                avgUnitCost = BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
                totalCogs = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            }
        } else {
            BigDecimal need = qty;
            BigDecimal rawCogs = BigDecimal.ZERO;
            List<StockValuationLayer> touched = new ArrayList<>();
            for (StockValuationLayer layer : openLayers) {
                if (need.compareTo(BigDecimal.ZERO) <= 0) break;
                BigDecimal avail = layer.getRemainingQty();
                BigDecimal take = need.min(avail);
                rawCogs = rawCogs.add(take.multiply(layer.getUnitCost()));
                if ((resolvedLot == null || resolvedLot.isBlank()) && layer.getLotCode() != null && !layer.getLotCode().isBlank()) {
                    resolvedLot = layer.getLotCode();
                }
                layer.setRemainingQty(avail.subtract(take).setScale(3, RoundingMode.HALF_UP));
                touched.add(layer);
                need = need.subtract(take);
            }
            if (!touched.isEmpty()) {
                layerRepository.saveAll(touched);
            }
            totalCogs = rawCogs.setScale(2, RoundingMode.HALF_UP);
            avgUnitCost = totalCogs.divide(qty, 4, RoundingMode.HALF_UP);
        }

        if ((movement.getLotCode() == null || movement.getLotCode().isBlank()) && resolvedLot != null) {
            movement.setLotCode(resolvedLot);
        }
        movement.setUnitCost(avgUnitCost);
        movement.setTotalValue(totalCogs);
        StockMovement savedOut = stockMovementRepository.save(movement);
        accountingPostingService.postInventoryMovement(savedOut);
        return savedOut;
    }

    @Transactional(readOnly = true)
    public BigDecimal getCurrentWeightedUnitCost(Long orgId, Long itemId, Long warehouseId) {
        List<StockValuationLayer> open = layerRepository.findOpenLayersFifo(orgId, itemId, warehouseId);
        BigDecimal qty = BigDecimal.ZERO;
        BigDecimal val = BigDecimal.ZERO;
        for (StockValuationLayer l : open) {
            qty = qty.add(l.getRemainingQty());
            val = val.add(l.getRemainingQty().multiply(l.getUnitCost()));
        }
        if (qty.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        }
        return val.divide(qty, 4, RoundingMode.HALF_UP);
    }

    @Transactional
    public ValuationMethod updateOrganizationValuationMethod(Long orgId, ValuationMethod method) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        if (method == null) {
            throw new IllegalArgumentException("Valuation method is required");
        }
        org.setValuationMethod(method);
        organizationRepository.save(org);
        return org.getValuationMethod();
    }

    @Transactional(readOnly = true)
    public InventoryValuationReportResponse getValuationReport(
            Long orgId,
            Long warehouseId,
            Long itemTypeId,
            String search
    ) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        ValuationMethod orgMethod = org.getValuationMethod() != null ? org.getValuationMethod() : ValuationMethod.FIFO;

        List<StockValuationLayer> openLayers = layerRepository.findAllOpenLayersWithDetails(orgId);
        String q = search != null && !search.isBlank() ? search.trim().toLowerCase(Locale.ROOT) : null;

        record Key(Long warehouseId, Long itemId) {}
        record Bucket(
                Item item,
                Warehouse warehouse,
                BigDecimal qty,
                BigDecimal value
        ) {}

        Map<Key, Bucket> map = new LinkedHashMap<>();
        for (StockValuationLayer layer : openLayers) {
            Item item = layer.getItem();
            Warehouse wh = layer.getWarehouse();
            if (warehouseId != null && !wh.getId().equals(warehouseId)) continue;
            if (itemTypeId != null && (item.getItemType() == null || !item.getItemType().getId().equals(itemTypeId))) continue;
            if (q != null) {
                boolean matches = (item.getName() != null && item.getName().toLowerCase(Locale.ROOT).contains(q))
                        || (item.getItemCode() != null && item.getItemCode().toLowerCase(Locale.ROOT).contains(q))
                        || (wh.getName() != null && wh.getName().toLowerCase(Locale.ROOT).contains(q));
                if (!matches) continue;
            }
            Key key = new Key(wh.getId(), item.getId());
            BigDecimal layerQty = layer.getRemainingQty();
            BigDecimal layerVal = layerQty.multiply(layer.getUnitCost());
            Bucket prev = map.get(key);
            if (prev == null) {
                map.put(key, new Bucket(item, wh, layerQty, layerVal));
            } else {
                map.put(key, new Bucket(item, wh, prev.qty().add(layerQty), prev.value().add(layerVal)));
            }
        }

        List<InventoryValuationRowResponse> rows = new ArrayList<>();
        BigDecimal totalQty = BigDecimal.ZERO;
        BigDecimal totalVal = BigDecimal.ZERO;

        for (Bucket b : map.values()) {
            BigDecimal qty = b.qty().setScale(3, RoundingMode.HALF_UP);
            BigDecimal val = b.value().setScale(2, RoundingMode.HALF_UP);
            BigDecimal avgCost = qty.compareTo(BigDecimal.ZERO) > 0
                    ? val.divide(qty, 4, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
            rows.add(new InventoryValuationRowResponse(
                    b.item().getId(),
                    b.item().getItemCode(),
                    b.item().getName(),
                    b.item().getItemType() != null ? b.item().getItemType().getName() : null,
                    b.warehouse().getId(),
                    b.warehouse().getWarehouseCode(),
                    b.warehouse().getName(),
                    b.item().getUnitOfMeasure(),
                    resolveMethod(org, b.item()),
                    qty,
                    avgCost,
                    val
            ));
            totalQty = totalQty.add(qty);
            totalVal = totalVal.add(val);
        }

        return new InventoryValuationReportResponse(
                orgMethod,
                totalQty.setScale(3, RoundingMode.HALF_UP),
                totalVal.setScale(2, RoundingMode.HALF_UP),
                rows.size(),
                rows
        );
    }

    @Transactional(readOnly = true)
    public byte[] generateValuationReportPdf(Long orgId, Long warehouseId, Long itemTypeId, String search) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        InventoryValuationReportResponse report = getValuationReport(orgId, warehouseId, itemTypeId, search);
        String currencyStr = LinearPdfBuilder.normalizeCurrencyCode(org.getBaseCurrency());

        LinearPdfBuilder builder = LinearPdfBuilder.create("Inventory Valuation Report", report.organizationValuationMethod().name(), org.getName())
                .subtitle("FIFO / Weighted Average Cost Layer Balance Sheet")
                .orgMeta(org.getCountry())
                .status(report.organizationValuationMethod().name())
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("ITEM", 30f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("WAREHOUSE", 20f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("METHOD", 12f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("QTY ON HAND", 12f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("UNIT COST", 13f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("VALUE", 13f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            for (InventoryValuationRowResponse r : report.items()) {
                                writer.addRow(
                                        LinearPdfBuilder.item(r.itemName(), r.itemCode() + " · " + r.unitOfMeasure()),
                                        LinearPdfBuilder.text(r.warehouseName()),
                                        LinearPdfBuilder.mono(r.valuationMethod().name()),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatQty(r.quantityOnHand())),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(r.weightedUnitCost(), currencyStr)),
                                        LinearPdfBuilder.numBold(LinearPdfBuilder.formatMoney(r.totalValue(), currencyStr))
                                );
                            }
                        }
                )
                .notesAndTotals(
                        "Valuation Summary",
                        "Open cost-layer valuation balances aggregated by item and warehouse.",
                        LinearPdfBuilder.TotalLine.row("Line Count", String.valueOf(report.itemWarehouseCount())),
                        LinearPdfBuilder.TotalLine.row("Total Quantity", LinearPdfBuilder.formatQty(report.totalQuantity())),
                        LinearPdfBuilder.TotalLine.grandTotal("Total Valuation (" + currencyStr + ")", LinearPdfBuilder.formatMoney(report.totalValuation(), currencyStr))
                );

        return builder.build();
    }

    private static BigDecimal safePositive(BigDecimal qty) {
        if (qty == null || qty.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        return qty;
    }
}
