package com.mandren.service.impl;

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateGoodsReceiptRequest;
import com.mandren.dto.request.GoodsReceiptItemRequest;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.GoodsReceiptService;
import com.mandren.service.IncomingInspectionService;
import com.mandren.service.InventoryValuationService;
import com.mandren.service.SerialGenealogyService;

import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class GoodsReceiptServiceImpl implements GoodsReceiptService {

    private final GoodsReceiptRepository goodsReceiptRepository;
    private final GoodsReceiptItemRepository goodsReceiptItemRepository;
    private final StockMovementRepository stockMovementRepository;
    private final PurchaseOrderRepository purchaseOrderRepository;
    private final OrganizationRepository organizationRepository;
    private final IncomingInspectionService incomingInspectionService;
    private final com.mandren.service.OrganizationConfigService organizationConfigService;
    private final com.mandren.service.ApprovalSubmissionService approvalSubmissionService;
    private final InventoryValuationService inventoryValuationService;
    private final SerialGenealogyService serialGenealogyService;
    private final com.mandren.service.WarehouseBinService warehouseBinService;

    private static final String GRN_PREFIX = "GRN-";

    @Override
    @Transactional(readOnly = true)
    public PageResponse<GoodsReceiptResponse> getGoodsReceipts(
            Long orgId,
            String search,
            GoodsReceiptStatus status,
            Pageable pageable) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Specification<GoodsReceipt> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                Predicate grnLike = cb.like(cb.lower(root.get("grnNumber")), pattern);
                Predicate poLike = cb.like(cb.lower(root.get("purchaseOrder").get("poNumber")), pattern);
                Predicate supplierLike = cb.like(cb.lower(root.get("purchaseOrder").get("supplier").get("name")), pattern);
                Predicate warehouseLike = cb.like(cb.lower(root.get("purchaseOrder").get("receivingWarehouse").get("name")), pattern);
                Predicate noteLike = cb.like(cb.lower(root.get("deliveryNoteNumber")), pattern);
                predicates.add(cb.or(grnLike, poLike, supplierLike, warehouseLike, noteLike));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<GoodsReceipt> page = goodsReceiptRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::mapToResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public GoodsReceiptResponse getGoodsReceiptById(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        GoodsReceipt grn = goodsReceiptRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Goods receipt not found with id: " + id));
        return mapToResponse(grn);
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextGrnNumber(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        int maxNum = goodsReceiptRepository.findMaxGrnNumberByOrganizationId(orgId);
        return String.format("%s%03d", GRN_PREFIX, maxNum + 1);
    }

    @Override
    @Transactional(readOnly = true)
    public GoodsReceiptSummaryResponse getSummary(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        long total = goodsReceiptRepository.countByOrganizationId(orgId);
        long draft = goodsReceiptRepository.countByOrganizationIdAndStatus(orgId, GoodsReceiptStatus.DRAFT);
        long posted = goodsReceiptRepository.countByOrganizationIdAndStatus(orgId, GoodsReceiptStatus.POSTED);

        return new GoodsReceiptSummaryResponse(total, draft, posted, total);
    }

    @Override
    @Transactional
    public List<PoEligibleForGrnResponse> getEligiblePurchaseOrders(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        List<PurchaseOrder> activePos = purchaseOrderRepository.findByOrganizationIdAndStatusInOrderByCreatedAtDesc(
                orgId,
                List.of(PurchaseOrderStatus.ISSUED, PurchaseOrderStatus.PARTIALLY_RECEIVED)
        );

        List<PoEligibleForGrnResponse> eligibleList = new ArrayList<>();

        for (PurchaseOrder po : activePos) {
            List<PoLineItemForGrnResponse> lineItems = new ArrayList<>();
            boolean hasRemaining = false;

            for (PurchaseOrderItem poItem : po.getItems()) {
                BigDecimal ordered = poItem.getQuantity();
                BigDecimal previouslyReceived = goodsReceiptItemRepository.sumPostedReceivedQuantityByPoItemId(poItem.getId());
                if (previouslyReceived == null) previouslyReceived = BigDecimal.ZERO;
                BigDecimal remaining = ordered.subtract(previouslyReceived);
                if (remaining.compareTo(BigDecimal.ZERO) < 0) {
                    remaining = BigDecimal.ZERO;
                }
                if (remaining.compareTo(BigDecimal.ZERO) > 0) {
                    hasRemaining = true;
                }

                lineItems.add(new PoLineItemForGrnResponse(
                        poItem.getId(),
                        poItem.getItem().getId(),
                        poItem.getItem().getItemCode(),
                        poItem.getItem().getName(),
                        poItem.getUnitOfMeasure(),
                        ordered,
                        previouslyReceived,
                        remaining
                ));
            }

            // If a PO has no remaining items left across all lines, auto-complete it and don't allow new GRNs!
            if (!hasRemaining && !lineItems.isEmpty()) {
                po.setStatus(PurchaseOrderStatus.COMPLETED);
                purchaseOrderRepository.save(po);
                log.info("PO {} auto-marked as COMPLETED because all line items are fulfilled", po.getPoNumber());
            } else {
                eligibleList.add(new PoEligibleForGrnResponse(
                        po.getId(),
                        po.getPoNumber(),
                        po.getStatus(),
                        po.getSupplier().getId(),
                        po.getSupplier().getSupplierCode(),
                        po.getSupplier().getName(),
                        po.getReceivingWarehouse().getId(),
                        po.getReceivingWarehouse().getWarehouseCode(),
                        po.getReceivingWarehouse().getName(),
                        po.getOrderDate(),
                        po.getExpectedDeliveryDate(),
                        lineItems
                ));
            }
        }

        return eligibleList;
    }

    @Override
    @Transactional(readOnly = true)
    public PoEligibleForGrnResponse getPurchaseOrderDetailsForGrn(Long orgId, Long poId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        PurchaseOrder po = purchaseOrderRepository.findByIdAndOrganizationId(poId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found with id: " + poId));

        List<PoLineItemForGrnResponse> lineItems = po.getItems().stream().map(poItem -> {
            BigDecimal ordered = poItem.getQuantity();
            BigDecimal previouslyReceived = goodsReceiptItemRepository.sumPostedReceivedQuantityByPoItemId(poItem.getId());
            if (previouslyReceived == null) previouslyReceived = BigDecimal.ZERO;
            BigDecimal remaining = ordered.subtract(previouslyReceived);
            if (remaining.compareTo(BigDecimal.ZERO) < 0) remaining = BigDecimal.ZERO;

            return new PoLineItemForGrnResponse(
                    poItem.getId(),
                    poItem.getItem().getId(),
                    poItem.getItem().getItemCode(),
                    poItem.getItem().getName(),
                    poItem.getUnitOfMeasure(),
                    ordered,
                    previouslyReceived,
                    remaining
            );
        }).toList();

        return new PoEligibleForGrnResponse(
                po.getId(),
                po.getPoNumber(),
                po.getStatus(),
                po.getSupplier().getId(),
                po.getSupplier().getSupplierCode(),
                po.getSupplier().getName(),
                po.getReceivingWarehouse().getId(),
                po.getReceivingWarehouse().getWarehouseCode(),
                po.getReceivingWarehouse().getName(),
                po.getOrderDate(),
                po.getExpectedDeliveryDate(),
                lineItems
        );
    }

    @Override
    @Transactional
    public GoodsReceiptResponse createGoodsReceipt(Long orgId, CreateGoodsReceiptRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        PurchaseOrder po = purchaseOrderRepository.findByIdAndOrganizationId(request.purchaseOrderId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found with id: " + request.purchaseOrderId()));

        if (po.getStatus() == PurchaseOrderStatus.COMPLETED) {
            throw new IllegalStateException("Cannot create goods receipt against completed purchase order " + po.getPoNumber());
        }
        if (po.getStatus() == PurchaseOrderStatus.CANCELLED) {
            throw new IllegalStateException("Cannot create goods receipt against cancelled purchase order " + po.getPoNumber());
        }
        if (po.getStatus() == PurchaseOrderStatus.DRAFT) {
            throw new IllegalStateException("Cannot create goods receipt against draft purchase order " + po.getPoNumber() + ". Order must be issued first.");
        }

        GoodsReceipt existingPending = goodsReceiptRepository
                .findByPurchaseOrderIdAndStatus(po.getId(), GoodsReceiptStatus.DRAFT)
                .stream()
                .filter(g -> g.getApprovalState() == com.mandren.entity.ApprovalState.PENDING_APPROVAL)
                .findFirst()
                .orElse(null);
        if (existingPending != null) {
            throw new IllegalArgumentException(
                    "Goods receipt " + existingPending.getGrnNumber() + " for " + po.getPoNumber()
                            + " is already pending approval. Approve or cancel it before creating another.");
        }

        String finalGrnNumber;
        if (request.grnNumber() != null && !request.grnNumber().trim().isBlank()) {
            finalGrnNumber = request.grnNumber().trim().toUpperCase();
        } else {
            finalGrnNumber = getNextGrnNumber(orgId);
        }

        if (goodsReceiptRepository.existsByOrganizationIdAndGrnNumberIgnoreCase(orgId, finalGrnNumber)) {
            throw new IllegalArgumentException("Goods receipt number '" + finalGrnNumber + "' already exists in this organization");
        }

        GoodsReceiptStatus targetStatus = request.status() != null ? request.status() : GoodsReceiptStatus.DRAFT;

        GoodsReceipt grn = GoodsReceipt.builder()
                .organization(org)
                .grnNumber(finalGrnNumber)
                .purchaseOrder(po)
                .receiptDate(request.receiptDate())
                .deliveryNoteNumber(request.deliveryNoteNumber() != null && !request.deliveryNoteNumber().isBlank() ? request.deliveryNoteNumber().trim() : null)
                .notes(request.notes() != null && !request.notes().isBlank() ? request.notes().trim() : null)
                .status(targetStatus)
                .build();

        Map<Long, PurchaseOrderItem> poItemMap = po.getItems().stream()
                .collect(Collectors.toMap(PurchaseOrderItem::getId, item -> item));

        BigDecimal totalReceivedInGrn = BigDecimal.ZERO;

        for (GoodsReceiptItemRequest itemReq : request.items()) {
            PurchaseOrderItem poItem = poItemMap.get(itemReq.purchaseOrderItemId());
            if (poItem == null) {
                throw new IllegalArgumentException("Purchase order line item " + itemReq.purchaseOrderItemId() + " not found in PO " + po.getPoNumber());
            }

            BigDecimal ordered = poItem.getQuantity();
            BigDecimal previouslyReceived = goodsReceiptItemRepository.sumPostedReceivedQuantityByPoItemId(poItem.getId());
            if (previouslyReceived == null) previouslyReceived = BigDecimal.ZERO;
            BigDecimal availableRemaining = ordered.subtract(previouslyReceived);
            if (availableRemaining.compareTo(BigDecimal.ZERO) < 0) availableRemaining = BigDecimal.ZERO;

            BigDecimal receivingNow = itemReq.receivedQuantity();
            if (receivingNow.compareTo(availableRemaining) > 0) {
                throw new IllegalArgumentException("Cannot receive " + receivingNow + " " + poItem.getUnitOfMeasure() +
                        " for item '" + poItem.getItem().getName() + "'. Maximum remaining allowed is " + availableRemaining);
            }

            BigDecimal newRemaining = availableRemaining.subtract(receivingNow);
            totalReceivedInGrn = totalReceivedInGrn.add(receivingNow);

            String lotCode = com.mandren.service.support.LotTrackingSupport.normalizeLotCode(itemReq.lotCode());
            LocalDate expiryDate = itemReq.expiryDate();
            com.mandren.service.support.LotTrackingSupport.requireForItem(
                    poItem.getItem().getTrackingMode(),
                    organizationConfigService.getFlowPolicies(orgId),
                    lotCode,
                    expiryDate,
                    "item '" + poItem.getItem().getName() + "'");

            GoodsReceiptItem grnItem = GoodsReceiptItem.builder()
                    .goodsReceipt(grn)
                    .purchaseOrderItem(poItem)
                    .item(poItem.getItem())
                    .unitOfMeasure(poItem.getUnitOfMeasure())
                    .orderedQuantity(ordered)
                    .previouslyReceivedQuantity(previouslyReceived)
                    .receivedQuantity(receivingNow)
                    .remainingQuantity(newRemaining)
                    .lotCode(lotCode)
                    .expiryDate(expiryDate)
                    .bin(warehouseBinService.resolveBin(orgId, po.getReceivingWarehouse().getId(), itemReq.binId()))
                    .serialNumbers(itemReq.serialNumbers() != null ? new ArrayList<>(itemReq.serialNumbers()) : new ArrayList<>())
                    .build();

            grn.addItem(grnItem);
        }

        GoodsReceipt savedGrn = goodsReceiptRepository.save(grn);

        // If POSTED directly upon creation, check approval first, then record stock movements
        if (targetStatus == GoodsReceiptStatus.POSTED) {
            if (approvalSubmissionService.submitIfRequired(
                    orgId,
                    com.mandren.entity.ApprovalEntityType.GOODS_RECEIPT,
                    savedGrn.getId(),
                    savedGrn.getGrnNumber(),
                    "GRN " + savedGrn.getGrnNumber() + " · PO " + po.getPoNumber(),
                    null,
                    java.util.Map.of()).isPresent()) {
                savedGrn.setStatus(GoodsReceiptStatus.DRAFT);
                savedGrn.setApprovalState(com.mandren.entity.ApprovalState.PENDING_APPROVAL);
                savedGrn = goodsReceiptRepository.save(savedGrn);
            } else {
                applyStockMovementsAndPoStatus(savedGrn, po);
            }
        }

        return mapToResponse(savedGrn);
    }

    @Override
    @Transactional
    public GoodsReceiptResponse postGoodsReceipt(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        GoodsReceipt grn = goodsReceiptRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Goods receipt not found with id: " + id));

        if (grn.getStatus() == GoodsReceiptStatus.POSTED) {
            throw new IllegalStateException("Goods receipt " + grn.getGrnNumber() + " is already posted");
        }
        if (grn.getStatus() == GoodsReceiptStatus.CANCELLED) {
            throw new IllegalStateException("Cannot post cancelled goods receipt " + grn.getGrnNumber());
        }

        PurchaseOrder po = purchaseOrderRepository.findByIdAndOrganizationIdForUpdate(
                        grn.getPurchaseOrder().getId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found"));
        if (po.getStatus() == PurchaseOrderStatus.COMPLETED) {
            throw new IllegalStateException("Associated purchase order " + po.getPoNumber() + " is already completed");
        }

        // Re-validate remaining ordered qty at post time (drafts can go stale)
        for (GoodsReceiptItem item : grn.getItems()) {
            PurchaseOrderItem poItem = item.getPurchaseOrderItem();
            BigDecimal ordered = poItem.getQuantity();
            BigDecimal previouslyReceived = goodsReceiptItemRepository.sumPostedReceivedQuantityByPoItemId(poItem.getId());
            if (previouslyReceived == null) previouslyReceived = BigDecimal.ZERO;
            BigDecimal availableRemaining = ordered.subtract(previouslyReceived);
            if (availableRemaining.compareTo(BigDecimal.ZERO) < 0) availableRemaining = BigDecimal.ZERO;
            if (item.getReceivedQuantity().compareTo(availableRemaining) > 0) {
                throw new IllegalArgumentException("Cannot post: receiving " + item.getReceivedQuantity()
                        + " for '" + item.getItem().getName() + "' exceeds remaining ordered qty "
                        + availableRemaining);
            }
        }

        if (grn.getApprovalState() != com.mandren.entity.ApprovalState.APPROVED
                && approvalSubmissionService.submitIfRequired(
                        orgId,
                        com.mandren.entity.ApprovalEntityType.GOODS_RECEIPT,
                        grn.getId(),
                        grn.getGrnNumber(),
                        "GRN " + grn.getGrnNumber() + " · PO " + po.getPoNumber(),
                        null,
                        java.util.Map.of()).isPresent()) {
            grn.setApprovalState(com.mandren.entity.ApprovalState.PENDING_APPROVAL);
            return mapToResponse(goodsReceiptRepository.save(grn));
        }

        grn.setStatus(GoodsReceiptStatus.POSTED);
        GoodsReceipt savedGrn = goodsReceiptRepository.save(grn);

        applyStockMovementsAndPoStatus(savedGrn, po);

        return mapToResponse(savedGrn);
    }

    @Override
    @Transactional
    public GoodsReceiptResponse cancelGoodsReceipt(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        GoodsReceipt grn = goodsReceiptRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Goods receipt not found with id: " + id));

        if (grn.getStatus() == GoodsReceiptStatus.POSTED) {
            throw new IllegalStateException("Cannot cancel an already POSTED goods receipt. Inventory has already moved.");
        }

        grn.setStatus(GoodsReceiptStatus.CANCELLED);
        GoodsReceipt saved = goodsReceiptRepository.save(grn);
        return mapToResponse(saved);
    }

    private void applyStockMovementsAndPoStatus(GoodsReceipt grn, PurchaseOrder po) {
        // Record Stock Movements for each item received with quantity > 0
        for (GoodsReceiptItem item : grn.getItems()) {
            if (item.getReceivedQuantity().compareTo(BigDecimal.ZERO) > 0) {
                StockMovement movement = StockMovement.builder()
                        .organization(grn.getOrganization())
                        .goodsReceipt(grn)
                        .purchaseOrder(po)
                        .item(item.getItem())
                        .warehouse(po.getReceivingWarehouse())
                        .bin(item.getBin())
                        .movementType("INBOUND_RECEIPT")
                        .quantity(item.getReceivedQuantity())
                        .unitOfMeasure(item.getUnitOfMeasure())
                        .movementDate(grn.getReceiptDate())
                        .referenceNumber(grn.getGrnNumber())
                        .lotCode(item.getLotCode())
                        .expiryDate(item.getExpiryDate())
                        .build();

                PurchaseOrderItem poLine = item.getPurchaseOrderItem();
                BigDecimal unitCost = BigDecimal.ZERO;
                if (poLine != null) {
                    if (poLine.getTaxableAmount() != null && poLine.getTaxableAmount().compareTo(BigDecimal.ZERO) > 0
                            && poLine.getQuantity() != null && poLine.getQuantity().compareTo(BigDecimal.ZERO) > 0) {
                        unitCost = poLine.getTaxableAmount().divide(poLine.getQuantity(), 4, RoundingMode.HALF_UP);
                    } else if (poLine.getUnitPrice() != null) {
                        unitCost = poLine.getUnitPrice();
                    }
                }
                inventoryValuationService.recordInbound(movement, unitCost);
                serialGenealogyService.onGoodsReceiptPosted(grn, item, po.getReceivingWarehouse());
            }
        }

        // Re-evaluate entire PO status across all line items
        boolean allCompleted = true;
        boolean anyReceived = false;

        for (PurchaseOrderItem poItem : po.getItems()) {
            BigDecimal ordered = poItem.getQuantity();
            BigDecimal totalReceived = goodsReceiptItemRepository.sumPostedReceivedQuantityByPoItemId(poItem.getId());
            if (totalReceived == null) totalReceived = BigDecimal.ZERO;

            if (totalReceived.compareTo(BigDecimal.ZERO) > 0) {
                anyReceived = true;
            }
            if (totalReceived.compareTo(ordered) < 0) {
                allCompleted = false;
            }
        }

        if (allCompleted) {
            po.setStatus(PurchaseOrderStatus.COMPLETED);
        } else if (anyReceived) {
            po.setStatus(PurchaseOrderStatus.PARTIALLY_RECEIVED);
        }

        purchaseOrderRepository.save(po);
        log.info("Updated PO {} status to {}", po.getPoNumber(), po.getStatus());

        // Hold stock for lines that require Incoming Quality Inspection when QC is enabled in org flow
        Long orgId = grn.getOrganization().getId();
        if (organizationConfigService.isModuleEnabled(orgId, "QUALITY")
                && organizationConfigService.getFlowPolicies(orgId).isIncomingQcRequired()) {
            incomingInspectionService.createPendingFromPostedGrn(orgId, grn, po);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<StockMovementResponse> getStockMovements(Long orgId, String search, Pageable pageable) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Specification<StockMovement> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                Predicate refLike = cb.like(cb.lower(root.get("referenceNumber")), pattern);
                Predicate poLike = cb.like(cb.lower(root.get("purchaseOrder").get("poNumber")), pattern);
                Predicate itemLike = cb.like(cb.lower(root.get("item").get("name")), pattern);
                Predicate whLike = cb.like(cb.lower(root.get("warehouse").get("name")), pattern);
                predicates.add(cb.or(refLike, poLike, itemLike, whLike));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<StockMovement> page = stockMovementRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::mapMovementToResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public List<StockMovementResponse> getStockMovementsForPo(Long orgId, Long poId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        purchaseOrderRepository.findByIdAndOrganizationId(poId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found with id: " + poId));
        return stockMovementRepository.findByPurchaseOrderIdOrderByCreatedAtDesc(poId)
                .stream()
                .map(this::mapMovementToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] generateGoodsReceiptPdf(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        GoodsReceipt grn = goodsReceiptRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Goods receipt not found with id: " + id));

        Organization org = grn.getOrganization();
        PurchaseOrder po = grn.getPurchaseOrder();
        Supplier s = po.getSupplier();
        Warehouse w = po.getReceivingWarehouse();

        return LinearPdfBuilder.create("Goods Receipt Note", grn.getGrnNumber(), org.getName())
                .subtitle("Procurement & Inbound Receiving")
                .orgMeta(org.getCountry())
                .status(grn.getStatus().name())
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Receipt Date", LinearPdfBuilder.formatDate(grn.getReceiptDate())),
                        LinearPdfBuilder.MetaField.mono("PO Reference", po.getPoNumber()),
                        LinearPdfBuilder.MetaField.mono("Delivery Note", grn.getDeliveryNoteNumber() != null && !grn.getDeliveryNoteNumber().isBlank() ? grn.getDeliveryNoteNumber() : "—"),
                        LinearPdfBuilder.MetaField.mono("Line Items", String.valueOf(grn.getItems().size()))
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of(
                                "Supplier",
                                s.getName() + " (" + s.getSupplierCode() + ")",
                                s.getContactPerson() != null && !s.getContactPerson().isBlank() ? "Attn: " + s.getContactPerson() : null,
                                s.getTaxId() != null && !s.getTaxId().isBlank() ? "Tax ID: " + s.getTaxId() : null,
                                s.getEmail(),
                                s.getPhone(),
                                s.getAddress()
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Receiving Warehouse",
                                w.getName() + " (" + w.getWarehouseCode() + ")",
                                w.getAddress(),
                                grn.getDeliveryNoteNumber() != null && !grn.getDeliveryNoteNumber().isBlank()
                                        ? "Challan / DN: " + grn.getDeliveryNoteNumber() : null
                        )
                )
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 6f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("ITEM", 44f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("UOM", 11f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("ORDERED", 13f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("RECEIVED", 13f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("REMAINING", 13f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            int idx = 1;
                            for (GoodsReceiptItem item : grn.getItems()) {
                                writer.addRow(
                                        LinearPdfBuilder.muted(String.valueOf(idx++)),
                                        LinearPdfBuilder.item(item.getItem().getName(), item.getItem().getItemCode()),
                                        LinearPdfBuilder.mono(item.getUnitOfMeasure()),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatQty(item.getOrderedQuantity())),
                                        LinearPdfBuilder.numBold(LinearPdfBuilder.formatQty(item.getReceivedQuantity())),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatQty(item.getRemainingQuantity()))
                                );
                            }
                        }
                )
                .notes("Receiving Notes", grn.getNotes())
                .signatures("Received By", "Quality Checked By")
                .build();
    }

    private GoodsReceiptResponse mapToResponse(GoodsReceipt grn) {
        List<GoodsReceiptItemResponse> items = grn.getItems().stream()
                .map(i -> new GoodsReceiptItemResponse(
                        i.getId(),
                        i.getPurchaseOrderItem().getId(),
                        i.getItem().getId(),
                        i.getItem().getItemCode(),
                        i.getItem().getName(),
                        i.getUnitOfMeasure(),
                        i.getOrderedQuantity(),
                        i.getPreviouslyReceivedQuantity(),
                        i.getReceivedQuantity(),
                        i.getRemainingQuantity(),
                        i.getLotCode(),
                        i.getExpiryDate()
                ))
                .toList();

        PurchaseOrder po = grn.getPurchaseOrder();

        return new GoodsReceiptResponse(
                grn.getId(),
                grn.getGrnNumber(),
                po.getId(),
                po.getPoNumber(),
                po.getStatus(),
                po.getSupplier().getId(),
                po.getSupplier().getSupplierCode(),
                po.getSupplier().getName(),
                po.getReceivingWarehouse().getId(),
                po.getReceivingWarehouse().getWarehouseCode(),
                po.getReceivingWarehouse().getName(),
                grn.getReceiptDate(),
                grn.getDeliveryNoteNumber(),
                grn.getNotes(),
                grn.getStatus(),
                grn.getApprovalState() != null ? grn.getApprovalState() : com.mandren.entity.ApprovalState.NOT_REQUIRED,
                items.size(),
                items,
                grn.getCreatedAt(),
                grn.getUpdatedAt()
        );
    }

    private StockMovementResponse mapMovementToResponse(StockMovement sm) {
        return new StockMovementResponse(
                sm.getId(),
                sm.getReferenceNumber(),
                sm.getGoodsReceipt().getId(),
                sm.getGoodsReceipt().getGrnNumber(),
                sm.getPurchaseOrder().getId(),
                sm.getPurchaseOrder().getPoNumber(),
                sm.getItem().getId(),
                sm.getItem().getItemCode(),
                sm.getItem().getName(),
                sm.getWarehouse().getId(),
                sm.getWarehouse().getWarehouseCode(),
                sm.getWarehouse().getName(),
                sm.getMovementType(),
                sm.getQuantity(),
                sm.getUnitOfMeasure(),
                sm.getMovementDate(),
                sm.getCreatedAt()
        );
    }
}
