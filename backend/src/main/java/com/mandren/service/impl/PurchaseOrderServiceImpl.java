package com.mandren.service.impl;

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreatePurchaseOrderRequest;
import com.mandren.dto.request.PurchaseOrderItemRequest;
import com.mandren.dto.request.UpdatePurchaseOrderRequest;
import com.mandren.dto.response.HsnTaxSummaryResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.PurchaseOrderItemResponse;
import com.mandren.dto.response.PurchaseOrderResponse;
import com.mandren.dto.response.PurchaseOrderSummaryResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.PurchaseOrderService;
import com.mandren.service.TaxCalculationService;

import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class PurchaseOrderServiceImpl implements PurchaseOrderService {

    private final PurchaseOrderRepository purchaseOrderRepository;
    private final GoodsReceiptRepository goodsReceiptRepository;
    private final OrganizationRepository organizationRepository;
    private final SupplierRepository supplierRepository;
    private final WarehouseRepository warehouseRepository;
    private final ItemRepository itemRepository;
    private final com.mandren.service.ApprovalSubmissionService approvalSubmissionService;
    private final com.mandren.service.CustomFieldService customFieldService;
    private final TaxCalculationService taxCalculationService;
    private final com.mandren.service.AuditLogService auditLogService;

    private static final String PO_PREFIX = "PO-";

    @Override
    @Transactional(readOnly = true)
    public PageResponse<PurchaseOrderResponse> getPurchaseOrders(
            Long orgId,
            String search,
            PurchaseOrderStatus status,
            Boolean overdue,
            Pageable pageable) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        LocalDate today = Boolean.TRUE.equals(overdue)
                ? LocalDate.now(resolveOrgZone(orgId))
                : null;

        Specification<PurchaseOrder> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (Boolean.TRUE.equals(overdue)) {
                predicates.add(root.get("status").in(
                        PurchaseOrderStatus.ISSUED,
                        PurchaseOrderStatus.PARTIALLY_RECEIVED
                ));
                predicates.add(cb.isNotNull(root.get("expectedDeliveryDate")));
                predicates.add(cb.lessThan(root.get("expectedDeliveryDate"), today));
            } else if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                Predicate poLike = cb.like(cb.lower(root.get("poNumber")), pattern);
                Predicate supplierLike = cb.like(cb.lower(root.get("supplier").get("name")), pattern);
                Predicate warehouseLike = cb.like(cb.lower(root.get("receivingWarehouse").get("name")), pattern);
                predicates.add(cb.or(poLike, supplierLike, warehouseLike));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<PurchaseOrder> page = purchaseOrderRepository.findAll(spec, pageable);
        List<Long> poIds = page.getContent().stream().map(PurchaseOrder::getId).toList();
        java.util.Map<Long, GoodsReceipt> pendingGrnByPoId = new java.util.HashMap<>();
        if (!poIds.isEmpty()) {
            for (GoodsReceipt grn : goodsReceiptRepository.findByPurchaseOrderIdInAndStatusAndApprovalState(
                    poIds, GoodsReceiptStatus.DRAFT, ApprovalState.PENDING_APPROVAL)) {
                pendingGrnByPoId.putIfAbsent(grn.getPurchaseOrder().getId(), grn);
            }
        }
        return PageResponse.from(page.map(po -> mapToResponse(po, pendingGrnByPoId.get(po.getId()))));
    }

    private ZoneId resolveOrgZone(Long orgId) {
        Organization org = organizationRepository.findById(orgId).orElse(null);
        if (org == null || org.getTimeZone() == null || org.getTimeZone().isBlank()) {
            return ZoneId.systemDefault();
        }
        try {
            return ZoneId.of(org.getTimeZone());
        } catch (Exception ex) {
            return ZoneId.systemDefault();
        }
    }

    @Override
    @Transactional(readOnly = true)
    public PurchaseOrderResponse getPurchaseOrderById(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        PurchaseOrder po = purchaseOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found with id: " + id));
        return mapToResponse(po);
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextPoNumber(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        int maxNum = purchaseOrderRepository.findMaxPoNumberByOrganizationId(orgId);
        return String.format("%s%03d", PO_PREFIX, maxNum + 1);
    }

    @Override
    @Transactional(readOnly = true)
    public PurchaseOrderSummaryResponse getSummary(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        long total = purchaseOrderRepository.countByOrganizationId(orgId);
        long draft = purchaseOrderRepository.countByOrganizationIdAndStatus(orgId, PurchaseOrderStatus.DRAFT);
        long issued = purchaseOrderRepository.countByOrganizationIdAndStatus(orgId, PurchaseOrderStatus.ISSUED);
        long partiallyReceived = purchaseOrderRepository.countByOrganizationIdAndStatus(orgId, PurchaseOrderStatus.PARTIALLY_RECEIVED);
        long completed = purchaseOrderRepository.countByOrganizationIdAndStatus(orgId, PurchaseOrderStatus.COMPLETED);
        long cancelled = purchaseOrderRepository.countByOrganizationIdAndStatus(orgId, PurchaseOrderStatus.CANCELLED);
        BigDecimal totalVal = purchaseOrderRepository.sumTotalValueByOrganizationId(orgId);

        return new PurchaseOrderSummaryResponse(total, draft, issued, partiallyReceived, completed, cancelled, totalVal != null ? totalVal : BigDecimal.ZERO);
    }

    @Override
    @Transactional
    public PurchaseOrderResponse createPurchaseOrder(Long orgId, CreatePurchaseOrderRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        Supplier supplier = supplierRepository.findByIdAndOrganizationId(request.supplierId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found with id: " + request.supplierId()));

        Warehouse warehouse = warehouseRepository.findByIdAndOrganizationId(request.receivingWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + request.receivingWarehouseId()));

        String finalPoNumber;
        if (request.poNumber() != null && !request.poNumber().trim().isBlank()) {
            finalPoNumber = request.poNumber().trim().toUpperCase();
        } else {
            finalPoNumber = getNextPoNumber(orgId);
        }

        if (purchaseOrderRepository.existsByOrganizationIdAndPoNumberIgnoreCase(orgId, finalPoNumber)) {
            throw new IllegalArgumentException("Purchase order number '" + finalPoNumber + "' already exists in this organization");
        }

        PurchaseOrderStatus initialStatus = request.status() != null ? request.status() : PurchaseOrderStatus.DRAFT;
        if (initialStatus == PurchaseOrderStatus.ISSUED) {
            var auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getAuthorities().stream().noneMatch(a -> a.getAuthority().equals("PO_APPROVE"))) {
                throw new AccessDeniedException("PO_APPROVE permission is required to issue a purchase order.");
            }
        }
        String currency = org.getBaseCurrency() != null && !org.getBaseCurrency().isBlank() ? org.getBaseCurrency() : "INR";

        PurchaseOrder po = PurchaseOrder.builder()
                .organization(org)
                .poNumber(finalPoNumber)
                .supplier(supplier)
                .receivingWarehouse(warehouse)
                .orderDate(request.orderDate())
                .expectedDeliveryDate(request.expectedDeliveryDate())
                .notes(request.notes() != null && !request.notes().isBlank() ? request.notes().trim() : null)
                .status(initialStatus)
                .currency(currency)
                .customFields(customFieldService.validateAndNormalize(orgId, "PURCHASE_ORDER", request.customFields()))
                .build();

        populatePurchaseOrderItems(po, orgId, request.items());
        PurchaseOrder saved = purchaseOrderRepository.save(po);
        if (initialStatus == PurchaseOrderStatus.ISSUED
                && approvalSubmissionService.submitIfRequired(
                        orgId,
                        com.mandren.entity.ApprovalEntityType.PURCHASE_ORDER,
                        saved.getId(),
                        saved.getPoNumber(),
                        "Purchase Order " + saved.getPoNumber() + " · " + supplier.getName(),
                        saved.getTotalAmount(),
                        saved.getCustomFields()).isPresent()) {
            saved.setStatus(PurchaseOrderStatus.DRAFT);
            saved.setApprovalState(com.mandren.entity.ApprovalState.PENDING_APPROVAL);
            saved = purchaseOrderRepository.save(saved);
        }
        log.info("Created purchase order {} (id: {}) for org {}", saved.getPoNumber(), saved.getId(), orgId);

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public PurchaseOrderResponse updatePurchaseOrder(Long orgId, Long id, UpdatePurchaseOrderRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        PurchaseOrder po = purchaseOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found with id: " + id));

        if (po.getStatus() != PurchaseOrderStatus.DRAFT) {
            throw new IllegalStateException("Only DRAFT purchase orders can be modified. Current status: " + po.getStatus());
        }

        Supplier supplier = supplierRepository.findByIdAndOrganizationId(request.supplierId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found with id: " + request.supplierId()));

        Warehouse warehouse = warehouseRepository.findByIdAndOrganizationId(request.receivingWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + request.receivingWarehouseId()));

        po.setSupplier(supplier);
        po.setReceivingWarehouse(warehouse);
        po.setOrderDate(request.orderDate());
        po.setExpectedDeliveryDate(request.expectedDeliveryDate());
        po.setNotes(request.notes() != null && !request.notes().isBlank() ? request.notes().trim() : null);

        if (request.customFields() != null) {
            po.setCustomFields(customFieldService.validateAndNormalize(orgId, "PURCHASE_ORDER", request.customFields()));
        }

        // Update items
        po.clearItems();
        populatePurchaseOrderItems(po, orgId, request.items());
        PurchaseOrder updated = purchaseOrderRepository.save(po);

        if (request.status() != null && request.status() != PurchaseOrderStatus.DRAFT) {
            if (request.status() != PurchaseOrderStatus.ISSUED) {
                throw new IllegalArgumentException("DRAFT purchase orders can only be updated to DRAFT or ISSUED.");
            }
            var auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getAuthorities().stream().noneMatch(a -> a.getAuthority().equals("PO_APPROVE"))) {
                throw new AccessDeniedException("PO_APPROVE permission is required to issue a purchase order.");
            }
            if (updated.getApprovalState() != com.mandren.entity.ApprovalState.APPROVED
                    && approvalSubmissionService.submitIfRequired(
                            orgId,
                            com.mandren.entity.ApprovalEntityType.PURCHASE_ORDER,
                            updated.getId(),
                            updated.getPoNumber(),
                            "Purchase Order " + updated.getPoNumber() + " · " + updated.getSupplier().getName(),
                            updated.getTotalAmount(),
                            updated.getCustomFields()).isPresent()) {
                updated.setApprovalState(com.mandren.entity.ApprovalState.PENDING_APPROVAL);
                updated = purchaseOrderRepository.save(updated);
            } else {
                updated.setStatus(PurchaseOrderStatus.ISSUED);
                updated = purchaseOrderRepository.save(updated);
            }
        }
        log.info("Updated purchase order {} (id: {}) for org {}", updated.getPoNumber(), updated.getId(), orgId);

        return mapToResponse(updated);
    }

    @Override
    @Transactional
    public PurchaseOrderResponse updateStatus(Long orgId, Long id, PurchaseOrderStatus newStatus) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        PurchaseOrder po = purchaseOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found with id: " + id));

        PurchaseOrderStatus currentStatus = po.getStatus();

        if (currentStatus == PurchaseOrderStatus.CANCELLED) {
            throw new IllegalStateException("Cannot change status of an already CANCELLED purchase order");
        }

        if (currentStatus == PurchaseOrderStatus.ISSUED && newStatus == PurchaseOrderStatus.DRAFT) {
            throw new IllegalStateException("Cannot revert an ISSUED purchase order back to DRAFT");
        }

        if (newStatus == PurchaseOrderStatus.ISSUED
                && po.getApprovalState() != com.mandren.entity.ApprovalState.APPROVED
                && approvalSubmissionService.submitIfRequired(
                        orgId,
                        com.mandren.entity.ApprovalEntityType.PURCHASE_ORDER,
                        po.getId(),
                        po.getPoNumber(),
                        "Purchase Order " + po.getPoNumber() + " · " + po.getSupplier().getName(),
                        po.getTotalAmount(),
                        po.getCustomFields()).isPresent()) {
            po.setApprovalState(com.mandren.entity.ApprovalState.PENDING_APPROVAL);
            return mapToResponse(purchaseOrderRepository.save(po));
        }

        po.setStatus(newStatus);
        PurchaseOrder saved = purchaseOrderRepository.save(po);
        auditLogService.record(orgId, "PROCUREMENT", "PURCHASE_ORDER", saved.getId(), saved.getPoNumber(),
                "STATUS_CHANGE", "PO " + saved.getPoNumber() + " " + currentStatus + " -> " + newStatus,
                java.util.Map.of("status", currentStatus.name()), java.util.Map.of("status", newStatus.name()));
        log.info("Updated purchase order {} status from {} to {}", saved.getPoNumber(), currentStatus, newStatus);

        return mapToResponse(saved);
    }

    private void populatePurchaseOrderItems(PurchaseOrder po, Long orgId, List<PurchaseOrderItemRequest> itemRequests) {
        TaxCalculationService.OrgTaxContext taxCtx = taxCalculationService.resolveContext(
                orgId, po.getSupplier() != null ? po.getSupplier().getTaxId() : null);
        java.util.Set<Long> seenItemIds = new java.util.HashSet<>();
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal taxTotal = BigDecimal.ZERO;
        BigDecimal total = BigDecimal.ZERO;

        for (PurchaseOrderItemRequest itemReq : itemRequests) {
            if (!seenItemIds.add(itemReq.itemId())) {
                Item dup = itemRepository.findByIdAndOrganizationId(itemReq.itemId(), orgId).orElse(null);
                String dupName = dup != null ? dup.getName() : "ID " + itemReq.itemId();
                throw new IllegalArgumentException("Item '" + dupName + "' is added more than once. Please adjust the quantity instead of adding the same item repeatedly.");
            }

            Item item = itemRepository.findByIdAndOrganizationId(itemReq.itemId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + itemReq.itemId()));

            String hsn = taxCalculationService.resolveHsnCode(itemReq.hsnCode(), item);
            BigDecimal gstPct = taxCalculationService.resolveEffectiveGstPercent(itemReq.gstPercent(), item, taxCtx);
            TaxCalculationService.LineCalculation calc = taxCalculationService.computeLine(
                    hsn, itemReq.quantity(), itemReq.unitPrice(),
                    itemReq.discountPercent(), itemReq.discountAmount(), gstPct, taxCtx.gstMode());

            PurchaseOrderItem orderItem = PurchaseOrderItem.builder()
                    .purchaseOrder(po)
                    .item(item)
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .quantity(itemReq.quantity())
                    .unitPrice(itemReq.unitPrice().setScale(2, RoundingMode.HALF_UP))
                    .lineAmount(calc.taxableAmount())
                    .build();
            TaxCalculationService.applyToLine(orderItem, calc);

            po.addItem(orderItem);
            subtotal = subtotal.add(calc.taxableAmount());
            taxTotal = taxTotal.add(calc.taxAmount());
            total = total.add(calc.lineTotal());
        }

        po.setSubtotal(subtotal.setScale(2, RoundingMode.HALF_UP));
        po.setTaxAmount(taxTotal.setScale(2, RoundingMode.HALF_UP));
        po.setGstTotals(taxCalculationService.aggregateHeaderTotals(po.getItems(), taxCtx.gstMode()));
        po.setTotalAmount(total.setScale(2, RoundingMode.HALF_UP));
    }

    private PurchaseOrderResponse mapToResponse(PurchaseOrder po) {
        GoodsReceipt pendingGrn = goodsReceiptRepository
                .findByPurchaseOrderIdAndStatus(po.getId(), GoodsReceiptStatus.DRAFT)
                .stream()
                .filter(g -> g.getApprovalState() == ApprovalState.PENDING_APPROVAL)
                .findFirst()
                .orElse(null);
        return mapToResponse(po, pendingGrn);
    }

    private PurchaseOrderResponse mapToResponse(PurchaseOrder po, GoodsReceipt pendingGrn) {
        List<PurchaseOrderItemResponse> itemResponses = po.getItems().stream()
                .map(item -> new PurchaseOrderItemResponse(
                        item.getId(),
                        item.getItem().getId(),
                        item.getItem().getItemCode(),
                        item.getItem().getName(),
                        item.getUnitOfMeasure(),
                        item.getHsnCode() != null ? item.getHsnCode() : item.getItem().getHsnCode(),
                        item.getQuantity(),
                        item.getUnitPrice(),
                        item.getDiscountPercent(),
                        item.getDiscountAmount(),
                        item.getTaxableAmount(),
                        item.getGstPercent(),
                        item.getCgstAmount(),
                        item.getSgstAmount(),
                        item.getIgstAmount(),
                        item.getLineTotal(),
                        item.getLineAmount()
                ))
                .toList();

        GstHeaderTotals gst = po.getGstTotals() != null ? po.getGstTotals() : GstHeaderTotals.zero();
        List<HsnTaxSummaryResponse> hsnSummary = taxCalculationService.summarizeByHsn(po.getItems());

        return new PurchaseOrderResponse(
                po.getId(),
                po.getPoNumber(),
                po.getSupplier().getId(),
                po.getSupplier().getSupplierCode(),
                po.getSupplier().getName(),
                po.getReceivingWarehouse().getId(),
                po.getReceivingWarehouse().getWarehouseCode(),
                po.getReceivingWarehouse().getName(),
                po.getOrderDate(),
                po.getExpectedDeliveryDate(),
                po.getNotes(),
                po.getStatus(),
                po.getApprovalState() != null ? po.getApprovalState() : com.mandren.entity.ApprovalState.NOT_REQUIRED,
                po.getSubtotal(),
                gst.getDiscountAmount(),
                po.getTaxAmount(),
                gst.getCgstAmount(),
                gst.getSgstAmount(),
                gst.getIgstAmount(),
                gst.getGstMode(),
                hsnSummary,
                po.getTotalAmount(),
                po.getCurrency(),
                po.getItems().size(),
                itemResponses,
                po.getCustomFields() != null ? po.getCustomFields() : java.util.Map.of(),
                po.getPurchaseRequisitionId(),
                po.getRfqId(),
                pendingGrn != null ? pendingGrn.getId() : null,
                pendingGrn != null ? pendingGrn.getGrnNumber() : null,
                po.getCreatedAt(),
                po.getUpdatedAt()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] generatePurchaseOrderPdf(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        PurchaseOrder po = purchaseOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found with id: " + id));

        Organization org = po.getOrganization();
        Supplier s = po.getSupplier();
        Warehouse w = po.getReceivingWarehouse();
        String currencyStr = LinearPdfBuilder.normalizeCurrencyCode(po.getCurrency());

        return LinearPdfBuilder.create("Purchase Order", po.getPoNumber(), org.getName())
                .subtitle("Procurement & Supply Chain")
                .orgMeta(org.getCountry())
                .status(po.getStatus().name())
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Order Date", LinearPdfBuilder.formatDate(po.getOrderDate())),
                        LinearPdfBuilder.MetaField.mono("Expected Delivery", LinearPdfBuilder.formatDate(po.getExpectedDeliveryDate())),
                        LinearPdfBuilder.MetaField.mono("Currency", currencyStr),
                        LinearPdfBuilder.MetaField.mono("Line Items", String.valueOf(po.getItems().size()))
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
                                "Deliver To / Warehouse",
                                w.getName() + " (" + w.getWarehouseCode() + ")",
                                w.getAddress(),
                                po.getExpectedDeliveryDate() != null ? "Target Delivery: " + LinearPdfBuilder.formatDate(po.getExpectedDeliveryDate()) : null
                        )
                )
                .heroCallout(
                        LinearPdfBuilder.formatMoney(po.getTotalAmount(), currencyStr)
                                + (po.getExpectedDeliveryDate() != null ? " expected " + LinearPdfBuilder.formatDate(po.getExpectedDeliveryDate()) : " order total")
                )
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 5f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("ITEM", 39f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("UOM", 9f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("QTY", 11f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("RATE", 18f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("AMOUNT", 18f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            int index = 1;
                            for (PurchaseOrderItem item : po.getItems()) {
                                writer.addRow(
                                        LinearPdfBuilder.muted(String.valueOf(index++)),
                                        LinearPdfBuilder.item(item.getItem().getName(), item.getItem().getItemCode()),
                                        LinearPdfBuilder.mono(item.getUnitOfMeasure()),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatQty(item.getQuantity())),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(item.getUnitPrice(), currencyStr)),
                                        LinearPdfBuilder.numBold(LinearPdfBuilder.formatMoney(item.getLineAmount(), currencyStr))
                                );
                            }
                        }
                )
                .notesAndTotals(
                        "Notes & Instructions",
                        po.getNotes(),
                        LinearPdfBuilder.TotalLine.row("Line Items", String.valueOf(po.getItems().size())),
                        LinearPdfBuilder.TotalLine.grandTotal("Total (" + currencyStr + ")", LinearPdfBuilder.formatMoney(po.getTotalAmount(), currencyStr))
                )
                .signatures("Prepared By", "Authorized Signatory")
                .build();
    }
}
