package com.mandren.service.impl;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreatePurchaseOrderRequest;
import com.mandren.dto.request.CreateSubcontractOrderRequest;
import com.mandren.dto.request.PurchaseOrderItemRequest;
import com.mandren.dto.request.ReceiveSubcontractOrderRequest;
import com.mandren.dto.request.SubcontractLineRequest;
import com.mandren.dto.request.UpdateSubcontractOrderRequest;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.PurchaseOrderResponse;
import com.mandren.dto.response.SubcontractOrderResponse;
import com.mandren.dto.response.VendorStockAgingRowResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.*;
import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Slf4j
@Service
public class SubcontractOrderServiceImpl implements SubcontractOrderService {

    private static final String PREFIX = "SC-";

    private final SubcontractOrderRepository subcontractOrderRepository;
    private final OrganizationRepository organizationRepository;
    private final SupplierRepository supplierRepository;
    private final WarehouseRepository warehouseRepository;
    private final ItemRepository itemRepository;
    private final StockMovementRepository stockMovementRepository;
    private final StockAvailabilityService stockAvailabilityService;
    private final StockLockService stockLockService;
    private final InventoryValuationService inventoryValuationService;
    private final PurchaseOrderService purchaseOrderService;
    private final OrganizationConfigRepository orgConfigRepository;

    @Autowired
    public SubcontractOrderServiceImpl(
            SubcontractOrderRepository subcontractOrderRepository,
            OrganizationRepository organizationRepository,
            SupplierRepository supplierRepository,
            WarehouseRepository warehouseRepository,
            ItemRepository itemRepository,
            StockMovementRepository stockMovementRepository,
            StockAvailabilityService stockAvailabilityService,
            StockLockService stockLockService,
            InventoryValuationService inventoryValuationService,
            PurchaseOrderService purchaseOrderService,
            OrganizationConfigRepository orgConfigRepository) {
        this.subcontractOrderRepository = subcontractOrderRepository;
        this.organizationRepository = organizationRepository;
        this.supplierRepository = supplierRepository;
        this.warehouseRepository = warehouseRepository;
        this.itemRepository = itemRepository;
        this.stockMovementRepository = stockMovementRepository;
        this.stockAvailabilityService = stockAvailabilityService;
        this.stockLockService = stockLockService;
        this.inventoryValuationService = inventoryValuationService;
        this.purchaseOrderService = purchaseOrderService;
        this.orgConfigRepository = orgConfigRepository;
    }

    /** Backwards-compatible constructor for isolated lock tests. */
    public SubcontractOrderServiceImpl(
            SubcontractOrderRepository subcontractOrderRepository,
            OrganizationRepository organizationRepository,
            SupplierRepository supplierRepository,
            WarehouseRepository warehouseRepository,
            ItemRepository itemRepository,
            StockMovementRepository stockMovementRepository,
            StockAvailabilityService stockAvailabilityService,
            StockLockService stockLockService,
            InventoryValuationService inventoryValuationService) {
        this(subcontractOrderRepository, organizationRepository, supplierRepository,
                warehouseRepository, itemRepository, stockMovementRepository,
                stockAvailabilityService, stockLockService, inventoryValuationService, null, null);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<SubcontractOrderResponse> list(Long orgId, String search, SubcontractOrderStatus status, Pageable pageable) {
        requireOrg(orgId);
        Page<SubcontractOrderResponse> page = subcontractOrderRepository
                .search(orgId, blankToNull(search), status, pageable)
                .map(this::mapToResponse);
        return PageResponse.from(page);
    }

    @Override
    @Transactional(readOnly = true)
    public SubcontractOrderResponse get(Long orgId, Long id) {
        return mapToResponse(load(orgId, id));
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextJobNumber(Long orgId) {
        requireOrg(orgId);
        return String.format("%s%03d", PREFIX, subcontractOrderRepository.findMaxJobNumber(orgId, PREFIX) + 1);
    }

    @Override
    @Transactional
    public SubcontractOrderResponse create(Long orgId, CreateSubcontractOrderRequest request) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

        String jobNumber = request.jobNumber() == null || request.jobNumber().isBlank()
                ? getNextJobNumber(orgId)
                : request.jobNumber().trim().toUpperCase();
        if (subcontractOrderRepository.existsByOrganizationIdAndJobNumber(orgId, jobNumber)) {
            throw new IllegalArgumentException("Job number already exists: " + jobNumber);
        }

        SubcontractOrder order = SubcontractOrder.builder()
                .organization(org)
                .jobNumber(jobNumber)
                .supplier(loadSupplier(orgId, request.supplierId()))
                .issueWarehouse(loadWarehouse(orgId, request.issueWarehouseId()))
                .receiveWarehouse(loadWarehouse(orgId, request.receiveWarehouseId()))
                .jobDate(request.jobDate())
                .expectedReturnDate(request.expectedReturnDate())
                .notes(clean(request.notes()))
                .serviceChargePerUnit(nonNegRate(request.serviceChargePerUnit()))
                .challanNumber(clean(request.challanNumber()))
                .challanDate(request.challanDate())
                .issuedLotNumber(clean(request.issuedLotNumber()))
                .issuedExpiryDate(request.issuedExpiryDate())
                .status(SubcontractOrderStatus.DRAFT)
                .build();

        attachLines(orgId, order, request.materials(), request.outputs());
        SubcontractOrder saved = subcontractOrderRepository.save(order);
        log.info("Subcontract job created: id={}, number={}, orgId={}", saved.getId(), saved.getJobNumber(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SubcontractOrderResponse update(Long orgId, Long id, UpdateSubcontractOrderRequest request) {
        SubcontractOrder order = load(orgId, id);
        if (order.getStatus() != SubcontractOrderStatus.DRAFT) {
            throw new IllegalStateException("Only draft subcontract jobs can be edited");
        }
        order.setSupplier(loadSupplier(orgId, request.supplierId()));
        order.setIssueWarehouse(loadWarehouse(orgId, request.issueWarehouseId()));
        order.setReceiveWarehouse(loadWarehouse(orgId, request.receiveWarehouseId()));
        order.setJobDate(request.jobDate());
        order.setExpectedReturnDate(request.expectedReturnDate());
        order.setNotes(clean(request.notes()));
        order.setServiceChargePerUnit(nonNegRate(request.serviceChargePerUnit()));
        order.setChallanNumber(clean(request.challanNumber()));
        order.setChallanDate(request.challanDate());
        order.setIssuedLotNumber(clean(request.issuedLotNumber()));
        order.setIssuedExpiryDate(request.issuedExpiryDate());
        order.clearLines();
        attachLines(orgId, order, request.materials(), request.outputs());
        return mapToResponse(subcontractOrderRepository.save(order));
    }

    @Override
    @Transactional
    public SubcontractOrderResponse issue(Long orgId, Long id) {
        SubcontractOrder order = load(orgId, id);
        if (order.getStatus() != SubcontractOrderStatus.DRAFT) {
            throw new IllegalStateException("Only draft jobs can be issued. Current: " + order.getStatus());
        }
        if (order.getMaterials().isEmpty()) {
            throw new IllegalArgumentException("At least one material line is required to issue");
        }

        Warehouse warehouse = order.getIssueWarehouse();
        // Acquire locks in deterministic item-ID order before reading availability to prevent races and deadlocks
        Map<Long, Item> itemsById = new LinkedHashMap<>();
        Map<Long, BigDecimal> requiredByItem = new LinkedHashMap<>();
        for (SubcontractOrderMaterial line : order.getMaterials()) {
            Long itemId = line.getItem().getId();
            itemsById.putIfAbsent(itemId, line.getItem());
            requiredByItem.merge(itemId, line.getQuantity(), BigDecimal::add);
        }

        List<Item> lockedItems = itemsById.values().stream()
                .sorted(Comparator.comparing(Item::getId))
                .toList();
        for (Item item : lockedItems) {
            stockLockService.lockItemWarehouse(order.getOrganization(), item, warehouse);
        }

        for (Item item : lockedItems) {
            BigDecimal needed = requiredByItem.get(item.getId());
            BigDecimal available = stockAvailabilityService.getAvailable(orgId, item.getId(), warehouse.getId());
            if (available.compareTo(needed) < 0) {
                BigDecimal onHand = stockAvailabilityService.getOnHand(orgId, item.getId(), warehouse.getId());
                if (onHand.compareTo(needed) >= 0) {
                    throw new IllegalArgumentException(
                            "Insufficient available stock for " + item.getItemCode()
                                    + " in " + warehouse.getName()
                                    + " (need " + needed + ", available " + available
                                    + ", on hand " + onHand + " — stock held in QC/rejected)");
                }
                throw new IllegalArgumentException(
                        "Insufficient available stock for " + item.getItemCode()
                                + " in " + warehouse.getName()
                                + " (need " + needed + ", available " + available + ")");
            }
        }

        for (SubcontractOrderMaterial line : order.getMaterials()) {
            String lot = clean(line.getLotNumber()) != null ? line.getLotNumber() : order.getIssuedLotNumber();
            LocalDate exp = line.getExpiryDate() != null ? line.getExpiryDate() : order.getIssuedExpiryDate();
            inventoryValuationService.recordOutbound(StockMovement.builder()
                    .organization(order.getOrganization())
                    .item(line.getItem())
                    .warehouse(warehouse)
                    .movementType("SUBCONTRACT_ISSUE")
                    .quantity(line.getQuantity())
                    .unitOfMeasure(line.getUnitOfMeasure())
                    .movementDate(order.getJobDate())
                    .referenceNumber(order.getJobNumber())
                    .lotCode(lot)
                    .expiryDate(exp)
                    .build());
        }

        if (order.getChallanNumber() == null || order.getChallanNumber().isBlank()) {
            order.setChallanNumber("CH-" + order.getJobNumber());
        }
        if (order.getChallanDate() == null) {
            order.setChallanDate(LocalDate.now());
        }
        order.setStatus(SubcontractOrderStatus.ISSUED);
        order.setIssuedAt(LocalDateTime.now());
        SubcontractOrder saved = subcontractOrderRepository.save(order);
        log.info("Subcontract job issued: id={}, number={}", saved.getId(), saved.getJobNumber());
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SubcontractOrderResponse receive(Long orgId, Long id, ReceiveSubcontractOrderRequest request) {
        SubcontractOrder order = load(orgId, id);
        if (order.getStatus() != SubcontractOrderStatus.ISSUED
                && order.getStatus() != SubcontractOrderStatus.PARTIALLY_RECEIVED) {
            throw new IllegalStateException("Only issued or partially received jobs can be received. Current: " + order.getStatus());
        }

        Map<Long, ReceiveSubcontractOrderRequest.ReceiveLine> lineById = new HashMap<>();
        for (ReceiveSubcontractOrderRequest.ReceiveLine rl : request.outputs()) {
            if (rl.receivedQuantity() == null || rl.receivedQuantity().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Received quantity cannot be negative");
            }
            if (rl.rejectedQuantity() != null && rl.rejectedQuantity().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Rejected quantity cannot be negative");
            }
            if (rl.scrapQuantity() != null && rl.scrapQuantity().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Scrap quantity cannot be negative");
            }
            lineById.put(rl.outputLineId(), rl);
        }

        LocalDate recDate = request.receivedDate() != null ? request.receivedDate() : LocalDate.now();
        String hdrLot = clean(request.lotNumber());
        LocalDate hdrExp = request.expiryDate();
        Warehouse warehouse = order.getReceiveWarehouse();

        int receiptSeq = (order.getReceipts() != null ? order.getReceipts().size() : 0) + 1;
        String receiptNumber = order.getJobNumber() + "-R" + receiptSeq;
        SubcontractReceipt receipt = SubcontractReceipt.builder()
                .subcontractOrder(order)
                .receiptNumber(receiptNumber)
                .receivedDate(recDate)
                .warehouse(warehouse)
                .lotNumber(hdrLot)
                .expiryDate(hdrExp)
                .notes(clean(request.notes()))
                .build();

        BigDecimal totalAddedAccounted = BigDecimal.ZERO;
        BigDecimal totalExpectedOut = order.getOutputs().stream()
                .map(SubcontractOrderOutput::getExpectedQuantity)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal matUnitShare = estimateMaterialCostSharePerUnit(orgId, order, totalExpectedOut);

        for (SubcontractOrderOutput line : order.getOutputs()) {
            ReceiveSubcontractOrderRequest.ReceiveLine rl = lineById.get(line.getId());
            if (rl == null) continue;

            BigDecimal rec = nz(rl.receivedQuantity()).setScale(3, RoundingMode.HALF_UP);
            BigDecimal rej = nz(rl.rejectedQuantity()).setScale(3, RoundingMode.HALF_UP);
            BigDecimal scr = nz(rl.scrapQuantity()).setScale(3, RoundingMode.HALF_UP);
            BigDecimal delta = rec.add(rej).add(scr);
            if (delta.compareTo(BigDecimal.ZERO) <= 0) continue;

            BigDecimal remaining = remainingQty(line);
            if (delta.compareTo(remaining) > 0) {
                throw new IllegalArgumentException("Cannot receive/reject/scrap " + delta + " for "
                        + line.getItem().getItemCode() + " (remaining pending at vendor: " + remaining + ").");
            }

            totalAddedAccounted = totalAddedAccounted.add(delta);
            String effLot = clean(rl.lotNumber()) != null ? clean(rl.lotNumber()) : hdrLot;
            LocalDate effExp = rl.expiryDate() != null ? rl.expiryDate() : hdrExp;

            line.setReceivedQuantity(nz(line.getReceivedQuantity()).add(rec).setScale(3, RoundingMode.HALF_UP));
            line.setRejectedQuantity(nz(line.getRejectedQuantity()).add(rej).setScale(3, RoundingMode.HALF_UP));
            line.setScrapQuantity(nz(line.getScrapQuantity()).add(scr).setScale(3, RoundingMode.HALF_UP));

            receipt.getItems().add(SubcontractReceiptItem.builder()
                    .receipt(receipt)
                    .outputLine(line)
                    .item(line.getItem())
                    .receivedQty(rec)
                    .rejectedQty(rej)
                    .scrapQty(scr)
                    .lotNumber(effLot)
                    .expiryDate(effExp)
                    .build());

            if (rec.compareTo(BigDecimal.ZERO) > 0) {
                BigDecimal currentWeighted = inventoryValuationService.getCurrentWeightedUnitCost(
                        orgId, line.getItem().getId(), warehouse.getId());
                BigDecimal serviceCharge = nz(order.getServiceChargePerUnit());
                BigDecimal inboundUnitCost = matUnitShare.add(serviceCharge);
                if (inboundUnitCost.compareTo(BigDecimal.ZERO) <= 0) {
                    inboundUnitCost = currentWeighted;
                }
                inventoryValuationService.recordInbound(StockMovement.builder()
                        .organization(order.getOrganization())
                        .item(line.getItem())
                        .warehouse(warehouse)
                        .movementType("SUBCONTRACT_RECEIPT")
                        .quantity(rec)
                        .unitOfMeasure(line.getUnitOfMeasure())
                        .movementDate(recDate)
                        .referenceNumber(receiptNumber)
                        .lotCode(effLot)
                        .expiryDate(effExp)
                        .build(), inboundUnitCost);
            }
        }

        if (totalAddedAccounted.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("At least one output line must have quantity > 0.");
        }

        order.getReceipts().add(receipt);
        boolean allAccounted = order.getOutputs().stream()
                .allMatch(out -> remainingQty(out).compareTo(BigDecimal.ZERO) <= 0);
        if (allAccounted) {
            order.setStatus(SubcontractOrderStatus.COMPLETED);
            order.setReceivedAt(LocalDateTime.now());
        } else {
            order.setStatus(SubcontractOrderStatus.PARTIALLY_RECEIVED);
        }

        SubcontractOrder saved = subcontractOrderRepository.save(order);
        log.info("Subcontract partial receipt {}: status={} for job {}", receiptNumber, saved.getStatus(), saved.getJobNumber());
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SubcontractOrderResponse generateServicePurchaseOrder(Long orgId, Long id, BigDecimal overrideRatePerUnit) {
        SubcontractOrder order = load(orgId, id);
        if (order.getLinkedPurchaseOrderId() != null) {
            throw new IllegalStateException("Service PO already linked (PO ID: " + order.getLinkedPurchaseOrderId() + ").");
        }
        if (purchaseOrderService == null) {
            throw new IllegalStateException("PurchaseOrderService unavailable.");
        }
        BigDecimal rate = overrideRatePerUnit != null
                ? nonNegRate(overrideRatePerUnit)
                : nz(order.getServiceChargePerUnit());
        if (rate.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Service charge per unit must be greater than zero to generate a Service PO.");
        }
        order.setServiceChargePerUnit(rate);

        List<PurchaseOrderItemRequest> poLines = new ArrayList<>();
        for (SubcontractOrderOutput out : order.getOutputs()) {
            BigDecimal billQty = nz(out.getReceivedQuantity()).compareTo(BigDecimal.ZERO) > 0
                    ? nz(out.getReceivedQuantity())
                    : out.getExpectedQuantity();
            if (billQty.compareTo(BigDecimal.ZERO) > 0) {
                poLines.add(new PurchaseOrderItemRequest(
                        out.getItem().getId(),
                        billQty,
                        rate,
                        null,
                        null,
                        out.getItem().getDefaultGstPercent(),
                        out.getItem().getHsnCode()
                ));
            }
        }
        if (poLines.isEmpty()) {
            throw new IllegalStateException("No billable output quantities found on subcontract job.");
        }

        PurchaseOrderResponse createdPo = purchaseOrderService.createPurchaseOrder(orgId, new CreatePurchaseOrderRequest(
                null,
                order.getSupplier().getId(),
                order.getReceiveWarehouse().getId(),
                LocalDate.now(),
                order.getExpectedReturnDate(),
                "Job-work service charge for " + order.getJobNumber()
                        + (order.getChallanNumber() != null ? " (Challan " + order.getChallanNumber() + ")" : ""),
                PurchaseOrderStatus.DRAFT,
                poLines
        ));
        order.setLinkedPurchaseOrderId(createdPo.id());
        SubcontractOrder saved = subcontractOrderRepository.save(order);
        log.info("Generated Service PO {} for subcontract job {} in org {}", createdPo.poNumber(), order.getJobNumber(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<VendorStockAgingRowResponse> getVendorAgingReport(Long orgId) {
        requireOrg(orgId);
        LocalDate today = LocalDate.now();
        List<SubcontractOrder> openOrders = subcontractOrderRepository
                .findByOrganizationIdAndStatusInOrderByJobDateAscIdAsc(
                        orgId, List.of(SubcontractOrderStatus.ISSUED, SubcontractOrderStatus.PARTIALLY_RECEIVED));

        List<VendorStockAgingRowResponse> rows = new ArrayList<>();
        for (SubcontractOrder order : openOrders) {
            LocalDate issuedDate = order.getChallanDate() != null
                    ? order.getChallanDate()
                    : (order.getIssuedAt() != null ? order.getIssuedAt().toLocalDate() : order.getJobDate());
            long daysHeld = Math.max(0L, ChronoUnit.DAYS.between(issuedDate, today));
            String bucket = ageBucket(daysHeld);
            boolean exceedsLimit = daysHeld > 365;

            BigDecimal totalExp = order.getOutputs().stream()
                    .map(SubcontractOrderOutput::getExpectedQuantity)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal totalRem = order.getOutputs().stream()
                    .map(SubcontractOrderServiceImpl::remainingQty)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal pendingRatio = totalExp.compareTo(BigDecimal.ZERO) > 0
                    ? totalRem.divide(totalExp, 4, RoundingMode.HALF_UP).max(BigDecimal.ZERO)
                    : BigDecimal.ONE;

            for (SubcontractOrderMaterial mat : order.getMaterials()) {
                BigDecimal heldQty = mat.getQuantity().multiply(pendingRatio).setScale(3, RoundingMode.HALF_UP);
                if (heldQty.compareTo(BigDecimal.ZERO) <= 0) continue;
                rows.add(new VendorStockAgingRowResponse(
                        order.getId(),
                        order.getJobNumber(),
                        order.getChallanNumber(),
                        order.getSupplier().getId(),
                        order.getSupplier().getSupplierCode(),
                        order.getSupplier().getName(),
                        issuedDate,
                        daysHeld,
                        bucket,
                        exceedsLimit,
                        mat.getItem().getId(),
                        mat.getItem().getItemCode(),
                        mat.getItem().getName(),
                        mat.getQuantity(),
                        pendingRatio,
                        heldQty,
                        mat.getUnitOfMeasure(),
                        clean(mat.getLotNumber()) != null ? mat.getLotNumber() : order.getIssuedLotNumber()
                ));
            }
        }
        return rows;
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] generateSec143ChallanPdf(Long orgId, Long id) {
        SubcontractOrder order = load(orgId, id);
        Organization org = order.getOrganization();
        Supplier sup = order.getSupplier();
        Warehouse wh = order.getIssueWarehouse();
        String orgGstin = orgConfigRepository != null
                ? orgConfigRepository.findByOrganizationId(orgId)
                        .map(cfg -> cfg.getWorkspaceSettings() != null ? cfg.getWorkspaceSettings().getGstin() : null)
                        .orElse(null)
                : null;
        String challanNo = order.getChallanNumber() != null ? order.getChallanNumber() : ("CH-" + order.getJobNumber());
        LocalDate challanDate = order.getChallanDate() != null ? order.getChallanDate() : order.getJobDate();

        return LinearPdfBuilder.create("GST Section 143 Job-Work Challan", challanNo, org.getName())
                .subtitle("Delivery Challan for Movement of Inputs / Semi-Finished Goods for Job Work (Rule 55 / Sec. 143 CGST Act)")
                .orgMeta((orgGstin != null ? "GSTIN: " + orgGstin + " · " : "") + org.getCountry())
                .status(order.getStatus().name())
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Challan Date", LinearPdfBuilder.formatDate(challanDate)),
                        LinearPdfBuilder.MetaField.mono("Job Order", order.getJobNumber()),
                        LinearPdfBuilder.MetaField.mono("Expected Return", LinearPdfBuilder.formatDate(order.getExpectedReturnDate())),
                        LinearPdfBuilder.MetaField.mono("Issue Lot", order.getIssuedLotNumber() != null ? order.getIssuedLotNumber() : "—")
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of(
                                "Consignor (Principal)",
                                org.getName() + (orgGstin != null ? " · GSTIN: " + orgGstin : ""),
                                wh.getName() + " (" + wh.getWarehouseCode() + ")",
                                wh.getAddress()
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Consignee (Job Worker)",
                                sup.getName() + " (" + sup.getSupplierCode() + ")",
                                sup.getTaxId() != null ? "GSTIN / Tax ID: " + sup.getTaxId() : null,
                                sup.getAddress()
                        )
                )
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 6f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("ISSUED INPUT / COMPONENT", 44f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("HSN", 12f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("LOT", 14f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("UOM", 10f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("QTY", 14f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            int idx = 1;
                            for (SubcontractOrderMaterial m : order.getMaterials()) {
                                String lot = clean(m.getLotNumber()) != null ? m.getLotNumber() : (order.getIssuedLotNumber() != null ? order.getIssuedLotNumber() : "—");
                                writer.addRow(
                                        LinearPdfBuilder.muted(String.valueOf(idx++)),
                                        LinearPdfBuilder.item(m.getItem().getName(), m.getItem().getItemCode()),
                                        LinearPdfBuilder.mono(m.getItem().getHsnCode() != null ? m.getItem().getHsnCode() : "—"),
                                        LinearPdfBuilder.mono(lot),
                                        LinearPdfBuilder.mono(m.getUnitOfMeasure()),
                                        LinearPdfBuilder.numBold(LinearPdfBuilder.formatQty(m.getQuantity()))
                                );
                            }
                        }
                )
                .notes("Sec. 143 Declaration & Processing Instructions",
                        "Not for sale — sent for job work under Section 143 of CGST Act, returnable within 1 year. "
                                + (order.getNotes() != null ? order.getNotes() : ""))
                .signatures("Authorized Signatory (Principal)", "Received By (Job Worker)")
                .build();
    }

    @Override
    @Transactional
    public void cancel(Long orgId, Long id) {
        SubcontractOrder order = load(orgId, id);
        if (order.getStatus() != SubcontractOrderStatus.DRAFT) {
            throw new IllegalStateException("Only draft jobs can be cancelled");
        }
        order.setStatus(SubcontractOrderStatus.CANCELLED);
        subcontractOrderRepository.save(order);
    }

    private void attachLines(
            Long orgId,
            SubcontractOrder order,
            List<SubcontractLineRequest> materials,
            List<SubcontractLineRequest> outputs) {
        for (SubcontractLineRequest req : materials) {
            if (req.quantity() == null || req.quantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Material quantity must be positive");
            }
            Item item = loadItem(orgId, req.itemId());
            order.addMaterial(SubcontractOrderMaterial.builder()
                    .item(item)
                    .quantity(req.quantity())
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .lotNumber(clean(req.lotNumber()))
                    .expiryDate(req.expiryDate())
                    .build());
        }
        for (SubcontractLineRequest req : outputs) {
            if (req.quantity() == null || req.quantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Output quantity must be positive");
            }
            Item item = loadItem(orgId, req.itemId());
            order.addOutput(SubcontractOrderOutput.builder()
                    .item(item)
                    .expectedQuantity(req.quantity())
                    .receivedQuantity(null)
                    .rejectedQuantity(BigDecimal.ZERO)
                    .scrapQuantity(BigDecimal.ZERO)
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .build());
        }
    }

    private SubcontractOrder load(Long orgId, Long id) {
        requireOrg(orgId);
        return subcontractOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Subcontract job not found with id: " + id));
    }

    private Supplier loadSupplier(Long orgId, Long id) {
        return supplierRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found with id: " + id));
    }

    private Warehouse loadWarehouse(Long orgId, Long id) {
        return warehouseRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + id));
    }

    private Item loadItem(Long orgId, Long id) {
        return itemRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + id));
    }

    private void requireOrg(Long orgId) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
    }

    private String clean(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private BigDecimal estimateMaterialCostSharePerUnit(Long orgId, SubcontractOrder order, BigDecimal totalExpectedOut) {
        if (totalExpectedOut.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        BigDecimal totalMatCost = BigDecimal.ZERO;
        for (SubcontractOrderMaterial m : order.getMaterials()) {
            BigDecimal uCost = inventoryValuationService.getCurrentWeightedUnitCost(
                    orgId, m.getItem().getId(), order.getIssueWarehouse().getId());
            totalMatCost = totalMatCost.add(m.getQuantity().multiply(uCost));
        }
        return totalMatCost.divide(totalExpectedOut, 4, RoundingMode.HALF_UP);
    }

    private static BigDecimal remainingQty(SubcontractOrderOutput out) {
        BigDecimal accounted = nz(out.getReceivedQuantity())
                .add(nz(out.getRejectedQuantity()))
                .add(nz(out.getScrapQuantity()));
        return out.getExpectedQuantity().subtract(accounted).max(BigDecimal.ZERO);
    }

    private static BigDecimal nz(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    private static BigDecimal nonNegRate(BigDecimal v) {
        if (v == null) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        if (v.compareTo(BigDecimal.ZERO) < 0) throw new IllegalArgumentException("Service charge cannot be negative");
        return v.setScale(2, RoundingMode.HALF_UP);
    }

    private static String ageBucket(long days) {
        if (days <= 30) return "0-30 days";
        if (days <= 90) return "31-90 days";
        if (days <= 180) return "91-180 days";
        return "180+ days";
    }

    private SubcontractOrderResponse mapToResponse(SubcontractOrder o) {
        List<SubcontractOrderResponse.ReceiptSummary> receiptSummaries = o.getReceipts() == null ? List.of()
                : o.getReceipts().stream()
                .sorted(Comparator.comparing(SubcontractReceipt::getId))
                .map(r -> new SubcontractOrderResponse.ReceiptSummary(
                        r.getId(),
                        r.getReceiptNumber(),
                        r.getReceivedDate(),
                        r.getLotNumber(),
                        r.getExpiryDate(),
                        r.getNotes(),
                        r.getItems().stream()
                                .map(ri -> new SubcontractOrderResponse.ReceiptLine(
                                        ri.getId(),
                                        ri.getOutputLine().getId(),
                                        ri.getItem().getId(),
                                        ri.getItem().getItemCode(),
                                        ri.getItem().getName(),
                                        ri.getReceivedQty(),
                                        ri.getRejectedQty(),
                                        ri.getScrapQty(),
                                        ri.getLotNumber(),
                                        ri.getExpiryDate()
                                ))
                                .toList()
                ))
                .toList();

        return new SubcontractOrderResponse(
                o.getId(),
                o.getJobNumber(),
                o.getSupplier().getId(),
                o.getSupplier().getSupplierCode(),
                o.getSupplier().getName(),
                o.getIssueWarehouse().getId(),
                o.getIssueWarehouse().getWarehouseCode(),
                o.getIssueWarehouse().getName(),
                o.getReceiveWarehouse().getId(),
                o.getReceiveWarehouse().getWarehouseCode(),
                o.getReceiveWarehouse().getName(),
                o.getJobDate(),
                o.getExpectedReturnDate(),
                o.getNotes(),
                o.getStatus(),
                nz(o.getServiceChargePerUnit()),
                o.getLinkedPurchaseOrderId(),
                o.getLinkedPurchaseInvoiceId(),
                o.getChallanNumber(),
                o.getChallanDate(),
                o.getIssuedLotNumber(),
                o.getIssuedExpiryDate(),
                o.getIssuedAt(),
                o.getReceivedAt(),
                o.getMaterials().stream().map(m -> new SubcontractOrderResponse.MaterialLine(
                        m.getId(),
                        m.getItem().getId(),
                        m.getItem().getItemCode(),
                        m.getItem().getName(),
                        m.getQuantity(),
                        m.getUnitOfMeasure(),
                        m.getLotNumber(),
                        m.getExpiryDate()
                )).toList(),
                o.getOutputs().stream().map(out -> new SubcontractOrderResponse.OutputLine(
                        out.getId(),
                        out.getItem().getId(),
                        out.getItem().getItemCode(),
                        out.getItem().getName(),
                        out.getExpectedQuantity(),
                        nz(out.getReceivedQuantity()),
                        nz(out.getRejectedQuantity()),
                        nz(out.getScrapQuantity()),
                        remainingQty(out),
                        out.getUnitOfMeasure()
                )).toList(),
                receiptSummaries,
                o.getCreatedAt(),
                o.getUpdatedAt()
        );
    }
}
