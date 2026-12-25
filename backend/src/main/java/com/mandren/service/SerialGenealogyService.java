package com.mandren.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.response.BackwardTraceResponse;
import com.mandren.dto.response.ForwardTraceResponse;
import com.mandren.dto.response.StockSerialResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;

import java.math.BigDecimal;
import java.util.*;

@Service
@RequiredArgsConstructor
public class SerialGenealogyService {

    private final StockSerialRepository serialRepository;
    private final SerialGenealogyLinkRepository genealogyRepository;
    private final StockMovementRepository stockMovementRepository;
    private final MaterialIssueRepository materialIssueRepository;
    private final ItemRepository itemRepository;

    @Transactional(readOnly = true)
    public List<StockSerialResponse> listSerials(Long orgId, Long itemId, Long warehouseId, StockSerialStatus status) {
        requireOrg(orgId);
        List<StockSerial> list;
        if (itemId != null && warehouseId != null && status != null) {
            list = serialRepository.findByOrganizationIdAndItemIdAndWarehouseIdAndStatusOrderBySerialNumberAsc(
                    orgId, itemId, warehouseId, status);
        } else if (itemId != null && status != null) {
            list = serialRepository.findByOrganizationIdAndItemIdAndStatusOrderBySerialNumberAsc(orgId, itemId, status);
        } else {
            list = serialRepository.findByOrganizationIdOrderByCreatedAtDescIdDesc(orgId).stream()
                    .filter(s -> itemId == null || s.getItem().getId().equals(itemId))
                    .filter(s -> warehouseId == null || (s.getWarehouse() != null && s.getWarehouse().getId().equals(warehouseId)))
                    .filter(s -> status == null || s.getStatus() == status)
                    .toList();
        }
        return list.stream().map(this::mapSerial).toList();
    }

    @Transactional(readOnly = true)
    public List<String> generateSerials(Long orgId, Long itemId, String prefix, int count) {
        requireOrg(orgId);
        if (count <= 0 || count > 500) {
            throw new IllegalArgumentException("Serial generation count must be between 1 and 500.");
        }
        Item item = itemRepository.findByIdAndOrganizationId(itemId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + itemId));
        String cleanPrefix = (prefix != null && !prefix.isBlank()) ? prefix.trim() : item.getItemCode() + "-SN-";

        Set<String> existing = new HashSet<>();
        for (StockSerial s : serialRepository.findByOrganizationIdOrderByCreatedAtDescIdDesc(orgId)) {
            if (s.getItem().getId().equals(itemId)) {
                existing.add(s.getSerialNumber().toUpperCase(Locale.ROOT));
            }
        }
        List<String> generated = new ArrayList<>(count);
        int seq = 1;
        while (generated.size() < count) {
            String candidate = cleanPrefix + String.format("%04d", seq++);
            if (!existing.contains(candidate.toUpperCase(Locale.ROOT))) {
                generated.add(candidate);
                existing.add(candidate.toUpperCase(Locale.ROOT));
            }
        }
        return generated;
    }

    @Transactional
    public void onGoodsReceiptPosted(GoodsReceipt grn, GoodsReceiptItem line, Warehouse wh) {
        Item item = line.getItem();
        if (item.getTrackingMode() != ItemTrackingMode.SERIAL) {
            return;
        }
        List<String> serials = validateExactSerials(item, line.getReceivedQuantity(), line.getSerialNumbers(), "Goods Receipt");
        line.setSerialNumbers(serials);

        Long orgId = grn.getOrganization().getId();
        for (String sn : serials) {
            if (serialRepository.findByOrganizationIdAndItemIdAndSerialNumberIgnoreCase(orgId, item.getId(), sn).isPresent()) {
                throw new IllegalArgumentException(
                        "Duplicate serial number '" + sn + "' already exists for item " + item.getItemCode());
            }
            serialRepository.save(StockSerial.builder()
                    .organization(grn.getOrganization())
                    .item(item)
                    .serialNumber(sn)
                    .lotCode(line.getLotCode())
                    .warehouse(wh)
                    .status(StockSerialStatus.IN_STOCK)
                    .sourceGrn(grn)
                    .build());
        }
    }

    @Transactional
    public void onMaterialIssuePosted(
            MaterialIssue issue, MaterialIssueItem line, ProductionOrder order, Warehouse wh, StockMovement movement) {
        Item mat = line.getMaterial();
        Long orgId = issue.getOrganization().getId();
        if ((line.getLotCode() == null || line.getLotCode().isBlank()) && movement != null && movement.getLotCode() != null) {
            line.setLotCode(movement.getLotCode());
        }
        if (mat.getTrackingMode() != ItemTrackingMode.SERIAL) {
            return;
        }
        List<String> serials = validateExactSerials(mat, line.getIssueQuantity(), line.getSerialNumbers(), "Material Issue");
        line.setSerialNumbers(serials);

        for (String sn : serials) {
            StockSerial serial = serialRepository
                    .findByOrganizationIdAndItemIdAndSerialNumberIgnoreCase(orgId, mat.getId(), sn)
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Serial number '" + sn + "' not found for item " + mat.getItemCode()));
            if (serial.getStatus() != StockSerialStatus.IN_STOCK) {
                throw new IllegalArgumentException(
                        "Serial number '" + sn + "' is not IN_STOCK (status: " + serial.getStatus() + ").");
            }
            if (serial.getWarehouse() != null && wh != null && !serial.getWarehouse().getId().equals(wh.getId())) {
                throw new IllegalArgumentException(
                        "Serial number '" + sn + "' is in warehouse " + serial.getWarehouse().getName()
                                + ", not source warehouse " + wh.getName());
            }
            serial.setStatus(StockSerialStatus.CONSUMED);
            serial.setConsumedMo(order);
            serialRepository.save(serial);
        }
    }

    @Transactional
    public String consumeMaintenanceSerials(Item item, Warehouse warehouse, BigDecimal quantity, List<String> serialNumbers) {
        List<String> serials = validateExactSerials(item, quantity, serialNumbers, "Spare issue");
        Set<String> lots = new HashSet<>();
        for (String number : serials) {
            StockSerial serial = serialRepository.findByOrganizationIdAndItemIdAndSerialNumberIgnoreCase(
                            item.getOrganization().getId(), item.getId(), number)
                    .orElseThrow(() -> new IllegalArgumentException("Serial " + number + " was not found for this item."));
            if (serial.getStatus() != StockSerialStatus.IN_STOCK
                    || serial.getWarehouse() == null || !serial.getWarehouse().getId().equals(warehouse.getId())) {
                throw new IllegalArgumentException("Serial " + number + " is unavailable in the selected warehouse.");
            }
            lots.add(com.mandren.service.support.LotTrackingSupport.normalizeLotCode(serial.getLotCode()));
            serial.setStatus(StockSerialStatus.CONSUMED);
        }
        if (lots.size() > 1) {
            throw new IllegalArgumentException("Issue serial numbers from different lots separately.");
        }
        return lots.isEmpty() ? null : lots.iterator().next();
    }

    @Transactional
    public void onProductionReceiptPosted(ProductionReceipt receipt, ProductionOrder order) {
        Item product = receipt.getProduct();
        if (product.getTrackingMode() != ItemTrackingMode.SERIAL) {
            return;
        }
        List<String> fgSerials = validateExactSerials(
                product, receipt.getReceiptQuantity(), receipt.getSerialNumbers(), "Production Receipt");
        receipt.setSerialNumbers(fgSerials);

        Long orgId = receipt.getOrganization().getId();
        List<StockSerial> createdFgSerials = new ArrayList<>();
        for (String sn : fgSerials) {
            if (serialRepository.findByOrganizationIdAndItemIdAndSerialNumberIgnoreCase(orgId, product.getId(), sn).isPresent()) {
                throw new IllegalArgumentException(
                        "Duplicate serial number '" + sn + "' already exists for finished item " + product.getItemCode());
            }
            createdFgSerials.add(serialRepository.save(StockSerial.builder()
                    .organization(receipt.getOrganization())
                    .item(product)
                    .serialNumber(sn)
                    .lotCode(receipt.getLotCode())
                    .warehouse(receipt.getReceivingWarehouse())
                    .status(StockSerialStatus.IN_STOCK)
                    .sourceMo(order)
                    .build()));
        }

        // Gather all component inputs consumed by this Production Order (both SERIAL components & LOT components)
        List<StockSerial> consumedComponentSerials =
                serialRepository.findByOrganizationIdAndConsumedMoIdOrderByIdAsc(orgId, order.getId());
        List<MaterialIssue> postedIssues = materialIssueRepository
                .findByOrganizationIdAndProductionOrderIdOrderByCreatedAtDesc(orgId, order.getId()).stream()
                .filter(mi -> mi.getStatus() == MaterialIssueStatus.POSTED)
                .toList();
        List<StockMovement> moMovements = stockMovementRepository.findByProductionOrderIdOrderByIdAsc(order.getId());

        for (StockSerial fg : createdFgSerials) {
            // Link serialized components
            for (StockSerial compSerial : consumedComponentSerials) {
                genealogyRepository.save(SerialGenealogyLink.builder()
                        .organization(receipt.getOrganization())
                        .productionOrder(order)
                        .parentFgSerial(fg)
                        .componentItem(compSerial.getItem())
                        .componentSerial(compSerial)
                        .componentLotCode(compSerial.getLotCode())
                        .sourceGrn(compSerial.getSourceGrn())
                        .quantityUsed(BigDecimal.ONE)
                        .build());
            }
            // Link non-serial components (LOT / unserialized raw materials)
            Set<Long> linkedSerialItems = new HashSet<>();
            consumedComponentSerials.forEach(s -> linkedSerialItems.add(s.getItem().getId()));
            Set<String> seenCompLotKey = new HashSet<>();
            for (MaterialIssue mi : postedIssues) {
                for (MaterialIssueItem miLine : mi.getItems()) {
                    Item mat = miLine.getMaterial();
                    if (linkedSerialItems.contains(mat.getId())) continue;
                    String lot = miLine.getLotCode();
                    if (lot == null || lot.isBlank()) {
                        lot = moMovements.stream()
                                .filter(m -> "MATERIAL_ISSUE".equals(m.getMovementType())
                                        && m.getItem().getId().equals(mat.getId())
                                        && m.getLotCode() != null && !m.getLotCode().isBlank())
                                .map(StockMovement::getLotCode)
                                .findFirst()
                                .orElse(null);
                    }
                    String dedupeKey = mat.getId() + "::" + (lot != null ? lot : "");
                    if (!seenCompLotKey.add(dedupeKey)) continue;

                    GoodsReceipt sourceGrn = lot != null
                            ? stockMovementRepository
                                    .findFirstByOrganizationIdAndItemIdAndLotCodeIgnoreCaseAndGoodsReceiptIsNotNullOrderByIdDesc(
                                            orgId, mat.getId(), lot)
                                    .map(StockMovement::getGoodsReceipt)
                                    .orElse(null)
                            : null;
                    genealogyRepository.save(SerialGenealogyLink.builder()
                            .organization(receipt.getOrganization())
                            .productionOrder(order)
                            .parentFgSerial(fg)
                            .componentItem(mat)
                            .componentLotCode(lot)
                            .sourceGrn(sourceGrn)
                            .quantityUsed(miLine.getIssueQuantity())
                            .build());
                }
            }
        }
    }

    @Transactional
    public void onDispatchPosted(DispatchOrder dispatch, DispatchOrderItem line, SalesOrder salesOrder) {
        Item item = line.getItem();
        if (item.getTrackingMode() != ItemTrackingMode.SERIAL) {
            return;
        }
        List<String> serials = validateExactSerials(item, line.getDispatchQuantity(), line.getSerialNumbers(), "Dispatch");
        line.setSerialNumbers(serials);

        Long orgId = dispatch.getOrganization().getId();
        Warehouse wh = salesOrder.getDispatchWarehouse();
        for (String sn : serials) {
            StockSerial serial = serialRepository
                    .findByOrganizationIdAndItemIdAndSerialNumberIgnoreCase(orgId, item.getId(), sn)
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Serial number '" + sn + "' not found for item " + item.getItemCode()));
            if (serial.getStatus() != StockSerialStatus.IN_STOCK) {
                throw new IllegalArgumentException(
                        "Serial number '" + sn + "' cannot be dispatched (status: " + serial.getStatus() + ").");
            }
            if (serial.getWarehouse() != null && wh != null && !serial.getWarehouse().getId().equals(wh.getId())) {
                throw new IllegalArgumentException(
                        "Serial number '" + sn + "' is in warehouse " + serial.getWarehouse().getName()
                                + ", not dispatch warehouse " + wh.getName());
            }
            serial.setStatus(StockSerialStatus.DISPATCHED);
            serial.setDispatch(dispatch);
            serial.setCustomer(salesOrder.getCustomer());
            serialRepository.save(serial);
        }
    }

    @Transactional(readOnly = true)
    public BackwardTraceResponse backwardTrace(Long orgId, String serialNumber, Long itemId) {
        requireOrg(orgId);
        if (serialNumber == null || serialNumber.isBlank()) {
            throw new IllegalArgumentException("Serial number is required for backward trace.");
        }
        String sn = serialNumber.trim();
        StockSerial fgSerial = itemId != null
                ? serialRepository.findByOrganizationIdAndItemIdAndSerialNumberIgnoreCase(orgId, itemId, sn)
                        .orElseThrow(() -> new ResourceNotFoundException("Serial number not found: " + sn))
                : serialRepository.findByOrganizationIdAndSerialNumberIgnoreCaseOrderByIdAsc(orgId, sn)
                        .stream().findFirst()
                        .orElseThrow(() -> new ResourceNotFoundException("Serial number not found: " + sn));

        List<SerialGenealogyLink> links = genealogyRepository.findByParentFgSerialIdOrderByIdAsc(fgSerial.getId());
        List<BackwardTraceResponse.ComponentNode> components = links.stream()
                .map(l -> {
                    GoodsReceipt grn = l.getSourceGrn();
                    return new BackwardTraceResponse.ComponentNode(
                            l.getComponentItem().getId(),
                            l.getComponentItem().getItemCode(),
                            l.getComponentItem().getName(),
                            l.getComponentSerial() != null ? l.getComponentSerial().getSerialNumber() : null,
                            l.getComponentLotCode(),
                            l.getQuantityUsed(),
                            grn != null ? grn.getId() : null,
                            grn != null ? grn.getGrnNumber() : null,
                            grn != null ? grn.getPurchaseOrder().getSupplier().getName() : null,
                            grn != null ? grn.getReceiptDate() : null);
                })
                .toList();

        return new BackwardTraceResponse(
                mapSerial(fgSerial),
                fgSerial.getSourceMo() != null ? fgSerial.getSourceMo().getOrderNumber() : null,
                fgSerial.getSourceMo() != null ? fgSerial.getSourceMo().getOrderDate() : null,
                fgSerial.getCustomer() != null ? fgSerial.getCustomer().getName() : null,
                fgSerial.getDispatch() != null ? fgSerial.getDispatch().getDispatchNumber() : null,
                fgSerial.getDispatch() != null ? fgSerial.getDispatch().getDispatchDate() : null,
                components);
    }

    @Transactional(readOnly = true)
    public ForwardTraceResponse forwardTrace(Long orgId, String lotCode, String serialNumber) {
        requireOrg(orgId);
        boolean byLot = lotCode != null && !lotCode.isBlank();
        String queryVal = byLot ? lotCode.trim()
                : (serialNumber != null && !serialNumber.isBlank() ? serialNumber.trim() : null);
        if (queryVal == null) {
            throw new IllegalArgumentException("Provide either lotCode or serialNumber for forward recall trace.");
        }

        List<ForwardTraceResponse.OriginReceipt> origins = new ArrayList<>();
        List<SerialGenealogyLink> links = new ArrayList<>();
        Set<Long> directSerialIds = new LinkedHashSet<>();

        if (byLot) {
            List<StockMovement> grnMoves = stockMovementRepository
                    .findByOrganizationIdAndLotCodeIgnoreCaseAndGoodsReceiptIsNotNullOrderByIdAsc(orgId, queryVal);
            for (StockMovement m : grnMoves) {
                GoodsReceipt grn = m.getGoodsReceipt();
                origins.add(new ForwardTraceResponse.OriginReceipt(
                        grn.getId(), grn.getGrnNumber(), grn.getReceiptDate(),
                        grn.getPurchaseOrder().getSupplier().getName(),
                        m.getItem().getItemCode(), m.getItem().getName(), m.getLotCode()));
            }
            links.addAll(genealogyRepository.findByOrganizationIdAndComponentLotCodeIgnoreCaseOrderByIdAsc(orgId, queryVal));
            for (StockSerial s : serialRepository.findByOrganizationIdAndLotCodeIgnoreCaseOrderByIdAsc(orgId, queryVal)) {
                directSerialIds.add(s.getId());
                if (s.getSourceGrn() != null && origins.stream().noneMatch(o -> o.grnId().equals(s.getSourceGrn().getId()))) {
                    origins.add(new ForwardTraceResponse.OriginReceipt(
                            s.getSourceGrn().getId(), s.getSourceGrn().getGrnNumber(), s.getSourceGrn().getReceiptDate(),
                            s.getSourceGrn().getPurchaseOrder().getSupplier().getName(),
                            s.getItem().getItemCode(), s.getItem().getName(), s.getLotCode()));
                }
            }
        } else {
            List<StockSerial> matched = serialRepository.findByOrganizationIdAndSerialNumberIgnoreCaseOrderByIdAsc(orgId, queryVal);
            for (StockSerial s : matched) {
                directSerialIds.add(s.getId());
                if (s.getSourceGrn() != null) {
                    origins.add(new ForwardTraceResponse.OriginReceipt(
                            s.getSourceGrn().getId(), s.getSourceGrn().getGrnNumber(), s.getSourceGrn().getReceiptDate(),
                            s.getSourceGrn().getPurchaseOrder().getSupplier().getName(),
                            s.getItem().getItemCode(), s.getItem().getName(), s.getLotCode()));
                }
                links.addAll(genealogyRepository.findByComponentSerialIdOrderByIdAsc(s.getId()));
            }
        }

        Map<Long, ForwardTraceResponse.AffectedOrder> orderMap = new LinkedHashMap<>();
        Map<Long, StockSerial> fgSerialMap = new LinkedHashMap<>();

        for (SerialGenealogyLink l : links) {
            ProductionOrder mo = l.getProductionOrder();
            orderMap.putIfAbsent(mo.getId(), new ForwardTraceResponse.AffectedOrder(
                    mo.getId(), mo.getOrderNumber(), mo.getOrderDate(),
                    mo.getProduct().getItemCode(), mo.getProduct().getName(), mo.getStatus().name()));
            StockSerial fg = l.getParentFgSerial();
            fgSerialMap.putIfAbsent(fg.getId(), fg);
        }

        for (Long sid : directSerialIds) {
            serialRepository.findById(sid).ifPresent(s -> {
                if (s.getSourceMo() != null) {
                    ProductionOrder mo = s.getSourceMo();
                    orderMap.putIfAbsent(mo.getId(), new ForwardTraceResponse.AffectedOrder(
                            mo.getId(), mo.getOrderNumber(), mo.getOrderDate(),
                            mo.getProduct().getItemCode(), mo.getProduct().getName(), mo.getStatus().name()));
                }
                if (s.getConsumedMo() != null) {
                    ProductionOrder mo = s.getConsumedMo();
                    orderMap.putIfAbsent(mo.getId(), new ForwardTraceResponse.AffectedOrder(
                            mo.getId(), mo.getOrderNumber(), mo.getOrderDate(),
                            mo.getProduct().getItemCode(), mo.getProduct().getName(), mo.getStatus().name()));
                }
                fgSerialMap.putIfAbsent(s.getId(), s);
            });
        }

        List<ForwardTraceResponse.AffectedSerial> affectedSerials = new ArrayList<>();
        Map<Long, ForwardTraceResponse.CustomerShipment> shipmentMap = new LinkedHashMap<>();
        for (StockSerial fg : fgSerialMap.values()) {
            affectedSerials.add(new ForwardTraceResponse.AffectedSerial(
                    fg.getId(), fg.getSerialNumber(),
                    fg.getItem().getItemCode(), fg.getItem().getName(), fg.getStatus(),
                    fg.getSourceMo() != null ? fg.getSourceMo().getOrderNumber() : null,
                    fg.getCustomer() != null ? fg.getCustomer().getName() : null,
                    fg.getDispatch() != null ? fg.getDispatch().getDispatchNumber() : null));
            if (fg.getDispatch() != null && fg.getCustomer() != null) {
                DispatchOrder d = fg.getDispatch();
                shipmentMap.computeIfAbsent(d.getId(), id -> new ForwardTraceResponse.CustomerShipment(
                        d.getId(), d.getDispatchNumber(), d.getDispatchDate(),
                        fg.getCustomer().getId(), fg.getCustomer().getName(), new ArrayList<>()))
                        .serialNumbers().add(fg.getSerialNumber());
            }
        }

        return new ForwardTraceResponse(
                queryVal,
                origins,
                new ArrayList<>(orderMap.values()),
                affectedSerials,
                new ArrayList<>(shipmentMap.values()));
    }

    private List<String> validateExactSerials(Item item, BigDecimal qty, List<String> rawSerials, String action) {
        if (qty == null || qty.compareTo(BigDecimal.ZERO) <= 0) {
            return List.of();
        }
        if (qty.stripTrailingZeros().scale() > 0) {
            throw new IllegalArgumentException(
                    action + ": serialized item " + item.getItemCode() + " requires a whole integer quantity.");
        }
        int expected = qty.intValueExact();
        List<String> cleaned = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        if (rawSerials != null) {
            for (String s : rawSerials) {
                if (s != null && !s.isBlank()) {
                    String trimmed = s.trim();
                    if (!seen.add(trimmed.toUpperCase(Locale.ROOT))) {
                        throw new IllegalArgumentException(
                                action + ": duplicate serial number '" + trimmed + "' supplied in line.");
                    }
                    cleaned.add(trimmed);
                }
            }
        }
        if (cleaned.size() != expected) {
            throw new IllegalArgumentException(
                    action + ": serialized item '" + item.getItemCode() + "' requires exactly "
                            + expected + " serial number(s), got " + cleaned.size() + ".");
        }
        return cleaned;
    }

    private StockSerialResponse mapSerial(StockSerial s) {
        return new StockSerialResponse(
                s.getId(),
                s.getItem().getId(),
                s.getItem().getItemCode(),
                s.getItem().getName(),
                s.getSerialNumber(),
                s.getLotCode(),
                s.getWarehouse() != null ? s.getWarehouse().getId() : null,
                s.getWarehouse() != null ? s.getWarehouse().getName() : null,
                s.getStatus(),
                s.getSourceGrn() != null ? s.getSourceGrn().getId() : null,
                s.getSourceGrn() != null ? s.getSourceGrn().getGrnNumber() : null,
                s.getSourceMo() != null ? s.getSourceMo().getId() : null,
                s.getSourceMo() != null ? s.getSourceMo().getOrderNumber() : null,
                s.getConsumedMo() != null ? s.getConsumedMo().getId() : null,
                s.getConsumedMo() != null ? s.getConsumedMo().getOrderNumber() : null,
                s.getDispatch() != null ? s.getDispatch().getId() : null,
                s.getDispatch() != null ? s.getDispatch().getDispatchNumber() : null,
                s.getCustomer() != null ? s.getCustomer().getId() : null,
                s.getCustomer() != null ? s.getCustomer().getName() : null,
                s.getCreatedAt());
    }

    private static void requireOrg(Long orgId) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
    }
}
