package com.mandren.service.impl;

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreatePurchaseInvoiceRequest;
import com.mandren.dto.request.PurchaseInvoiceItemRequest;
import com.mandren.dto.request.UpdatePurchaseInvoiceRequest;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.AccountingPostingService;
import com.mandren.service.DocumentAttachmentService;
import com.mandren.service.PurchaseInvoiceService;
import com.mandren.service.TaxCalculationService;
import com.mandren.util.AttachmentLimits;
import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class PurchaseInvoiceServiceImpl implements PurchaseInvoiceService {

    private final PurchaseInvoiceRepository purchaseInvoiceRepository;
    private final GoodsReceiptRepository goodsReceiptRepository;
    private final OrganizationRepository organizationRepository;
    private final SupplierPaymentRepository supplierPaymentRepository;
    private final TaxCalculationService taxCalculationService;
    private final DocumentAttachmentService documentAttachmentService;
    private final AccountingPostingService accountingPostingService;
    private final com.mandren.service.AuditLogService auditLogService;

    private static final String PI_PREFIX = "PI-";

    @Override
    @Transactional(readOnly = true)
    public PageResponse<PurchaseInvoiceResponse> getPurchaseInvoices(
            Long orgId,
            String search,
            PurchaseInvoiceStatus status,
            Pageable pageable) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Specification<PurchaseInvoice> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                Predicate invNumLike = cb.like(cb.lower(root.get("invoiceNumber")), pattern);
                Predicate suppInvLike = cb.like(cb.lower(root.get("supplierInvoiceNumber")), pattern);
                Predicate supplierLike = cb.like(cb.lower(root.get("supplier").get("name")), pattern);
                Predicate grnLike = cb.like(cb.lower(root.get("goodsReceipt").get("grnNumber")), pattern);
                Predicate poLike = cb.like(cb.lower(root.get("purchaseOrder").get("poNumber")), pattern);
                predicates.add(cb.or(invNumLike, suppInvLike, supplierLike, grnLike, poLike));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<PurchaseInvoice> page = purchaseInvoiceRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::mapToResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public PurchaseInvoiceResponse getPurchaseInvoiceById(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        PurchaseInvoice invoice = purchaseInvoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase invoice not found with id: " + id));
        return mapToResponse(invoice);
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextInvoiceNumber(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        int maxNum = purchaseInvoiceRepository.findMaxInvoiceNumberByOrganizationId(orgId);
        return String.format("%s%03d", PI_PREFIX, maxNum + 1);
    }

    @Override
    @Transactional(readOnly = true)
    public List<EligibleGrnResponse> getEligibleGoodsReceipts(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Specification<GoodsReceipt> spec = (root, query, cb) -> cb.and(
                cb.equal(root.get("organization").get("id"), orgId),
                cb.equal(root.get("status"), GoodsReceiptStatus.POSTED)
        );

        List<GoodsReceipt> postedGrns = goodsReceiptRepository.findAll(spec, Sort.by(Sort.Direction.DESC, "createdAt"));

        // Rule: Only 1 posted purchase invoice per GRN in V1
        return postedGrns.stream()
                .filter(grn -> !purchaseInvoiceRepository.existsByOrganizationIdAndGoodsReceiptIdAndStatus(
                        orgId, grn.getId(), PurchaseInvoiceStatus.POSTED))
                .map(this::mapToEligibleGrnResponse)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public EligibleGrnResponse getGoodsReceiptDetailsForInvoice(Long orgId, Long grnId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        GoodsReceipt grn = goodsReceiptRepository.findByIdAndOrganizationId(grnId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Goods receipt not found with id: " + grnId));

        if (grn.getStatus() != GoodsReceiptStatus.POSTED) {
            throw new IllegalArgumentException("Only posted Goods Receipts can be selected for purchase invoices. GRN status is " + grn.getStatus());
        }

        if (purchaseInvoiceRepository.existsByOrganizationIdAndGoodsReceiptIdAndStatus(orgId, grnId, PurchaseInvoiceStatus.POSTED)) {
            throw new IllegalStateException("A posted purchase invoice already exists for goods receipt " + grn.getGrnNumber());
        }

        return mapToEligibleGrnResponse(grn);
    }

    @Override
    @Transactional(readOnly = true)
    public PurchaseInvoiceSummaryResponse getSummary(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        long total = purchaseInvoiceRepository.countByOrganizationId(orgId);
        long draft = purchaseInvoiceRepository.countByOrganizationIdAndStatus(orgId, PurchaseInvoiceStatus.DRAFT);
        long posted = purchaseInvoiceRepository.countByOrganizationIdAndStatus(orgId, PurchaseInvoiceStatus.POSTED);
        BigDecimal totalPayable = purchaseInvoiceRepository.sumTotalPayableByOrganizationId(orgId);
        BigDecimal outstandingPayable = purchaseInvoiceRepository.sumOutstandingPayableByOrganizationId(orgId);

        return new PurchaseInvoiceSummaryResponse(total, draft, posted, totalPayable, outstandingPayable);
    }

    @Override
    @Transactional
    public PurchaseInvoiceResponse createPurchaseInvoice(Long orgId, CreatePurchaseInvoiceRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        PurchaseInvoiceStatus targetStatusEarly = request.status() != null ? request.status() : PurchaseInvoiceStatus.DRAFT;
        GoodsReceipt grn = (targetStatusEarly == PurchaseInvoiceStatus.POSTED
                ? goodsReceiptRepository.findByIdAndOrganizationIdForUpdate(request.goodsReceiptId(), orgId)
                : goodsReceiptRepository.findByIdAndOrganizationId(request.goodsReceiptId(), orgId))
                .orElseThrow(() -> new ResourceNotFoundException("Goods receipt not found with id: " + request.goodsReceiptId()));

        if (grn.getStatus() != GoodsReceiptStatus.POSTED) {
            throw new IllegalArgumentException("Only posted Goods Receipts can be selected for purchase invoices. GRN " + grn.getGrnNumber() + " status is " + grn.getStatus());
        }

        // Rule: For V1, allow one posted Purchase Invoice per GRN
        if (purchaseInvoiceRepository.existsByOrganizationIdAndGoodsReceiptIdAndStatus(orgId, grn.getId(), PurchaseInvoiceStatus.POSTED)) {
            throw new IllegalStateException("A posted purchase invoice already exists for goods receipt " + grn.getGrnNumber());
        }

        com.mandren.util.AttachmentLimits.validate(
                request.attachmentFileName(), request.attachmentContentType(), request.attachmentData());

        PurchaseOrder po = grn.getPurchaseOrder();
        Supplier supplier = po.getSupplier();

        // 2. Validate supplier invoice number uniqueness for the same supplier
        String cleanSuppInvNum = request.supplierInvoiceNumber().trim();
        if (purchaseInvoiceRepository.existsByOrganizationIdAndSupplierIdAndSupplierInvoiceNumberIgnoreCase(
                orgId, supplier.getId(), cleanSuppInvNum)) {
            throw new IllegalArgumentException("Supplier invoice number '" + cleanSuppInvNum + "' already exists for supplier '" + supplier.getName() + "' in this organization");
        }

        // 3. Invoice Number
        String finalInvoiceNumber;
        if (request.invoiceNumber() != null && !request.invoiceNumber().trim().isBlank()) {
            finalInvoiceNumber = request.invoiceNumber().trim().toUpperCase();
        } else {
            finalInvoiceNumber = getNextInvoiceNumber(orgId);
        }

        if (purchaseInvoiceRepository.existsByOrganizationIdAndInvoiceNumberIgnoreCase(orgId, finalInvoiceNumber)) {
            throw new IllegalArgumentException("Purchase invoice number '" + finalInvoiceNumber + "' already exists in this organization");
        }

        // 4. Validate Tax Amount
        BigDecimal taxAmount = request.taxAmount() != null ? request.taxAmount() : BigDecimal.ZERO;
        if (taxAmount.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Tax amount cannot be negative");
        }

        PurchaseInvoiceStatus targetStatus = targetStatusEarly;

        PurchaseInvoice invoice = PurchaseInvoice.builder()
                .organization(org)
                .invoiceNumber(finalInvoiceNumber)
                .supplierInvoiceNumber(cleanSuppInvNum)
                .invoiceDate(request.invoiceDate())
                .paymentDueDate(request.paymentDueDate())
                .goodsReceipt(grn)
                .purchaseOrder(po)
                .supplier(supplier)
                .taxAmount(taxAmount)
                .notes(request.notes() != null ? request.notes().trim() : null)
                .attachmentFileName(request.attachmentFileName())
                .attachmentContentType(request.attachmentContentType())
                .attachmentData(null)
                .status(targetStatus)
                .paidAmount(BigDecimal.ZERO)
                .build();

        // 5. Build and validate invoice items from GRN items
        buildAndValidateItems(invoice, grn, request.items());

        PurchaseInvoice saved = purchaseInvoiceRepository.save(invoice);
        if (saved.getStatus() == PurchaseInvoiceStatus.POSTED) {
            accountingPostingService.postPurchaseInvoice(saved);
        }
        if (request.attachmentData() != null && !request.attachmentData().isBlank()) {
            byte[] bytes = AttachmentLimits.decodeAndValidateBase64(
                    request.attachmentFileName(), request.attachmentContentType(), request.attachmentData());
            documentAttachmentService.storeBytes(
                    orgId, DocumentEntityType.PURCHASE_INVOICE, saved.getId(),
                    request.attachmentFileName() != null ? request.attachmentFileName() : saved.getInvoiceNumber() + ".pdf",
                    request.attachmentContentType(),
                    bytes, "INVOICE-ATT", "Rev A", null, "system");
        }
        log.info("Created purchase invoice {} with status {} for org {}", saved.getInvoiceNumber(), saved.getStatus(), orgId);

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public PurchaseInvoiceResponse updatePurchaseInvoice(Long orgId, Long id, UpdatePurchaseInvoiceRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        PurchaseInvoice invoice = purchaseInvoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase invoice not found with id: " + id));

        // Rule: Posted invoices cannot be edited
        if (invoice.getStatus() == PurchaseInvoiceStatus.POSTED) {
            throw new IllegalStateException("Cannot edit a posted purchase invoice");
        }

        // Validate supplier invoice number uniqueness
        String cleanSuppInvNum = request.supplierInvoiceNumber().trim();
        if (purchaseInvoiceRepository.existsByOrganizationIdAndSupplierIdAndSupplierInvoiceNumberIgnoreCaseAndIdNot(
                orgId, invoice.getSupplier().getId(), cleanSuppInvNum, id)) {
            throw new IllegalArgumentException("Supplier invoice number '" + cleanSuppInvNum + "' already exists for supplier '" + invoice.getSupplier().getName() + "' in this organization");
        }

        // Validate Tax Amount
        BigDecimal taxAmount = request.taxAmount() != null ? request.taxAmount() : BigDecimal.ZERO;
        if (taxAmount.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Tax amount cannot be negative");
        }

        PurchaseInvoiceStatus targetStatus = request.status() != null ? request.status() : invoice.getStatus();
        if (targetStatus == PurchaseInvoiceStatus.POSTED) {
            GoodsReceipt grn = goodsReceiptRepository.findByIdAndOrganizationIdForUpdate(
                            invoice.getGoodsReceipt().getId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Goods receipt not found"));
            if (purchaseInvoiceRepository.existsByOrganizationIdAndGoodsReceiptIdAndStatusAndIdNot(
                    orgId, grn.getId(), PurchaseInvoiceStatus.POSTED, id)) {
                throw new IllegalStateException("A posted purchase invoice already exists for goods receipt " + grn.getGrnNumber());
            }
        }

        invoice.setSupplierInvoiceNumber(cleanSuppInvNum);
        invoice.setInvoiceDate(request.invoiceDate());
        invoice.setPaymentDueDate(request.paymentDueDate());
        invoice.setTaxAmount(taxAmount);
        invoice.setNotes(request.notes() != null ? request.notes().trim() : null);
        if (request.attachmentFileName() != null) {
            com.mandren.util.AttachmentLimits.validate(
                    request.attachmentFileName(), request.attachmentContentType(), request.attachmentData());
            invoice.setAttachmentFileName(request.attachmentFileName());
            invoice.setAttachmentContentType(request.attachmentContentType());
            invoice.setAttachmentData(null);
        }
        invoice.setStatus(targetStatus);

        // Clear and rebuild items
        invoice.clearItems();
        buildAndValidateItems(invoice, invoice.getGoodsReceipt(), request.items());

        PurchaseInvoice saved = purchaseInvoiceRepository.save(invoice);
        if (saved.getStatus() == PurchaseInvoiceStatus.POSTED) {
            accountingPostingService.postPurchaseInvoice(saved);
        }
        if (request.attachmentData() != null && !request.attachmentData().isBlank()) {
            byte[] bytes = AttachmentLimits.decodeAndValidateBase64(
                    request.attachmentFileName(), request.attachmentContentType(), request.attachmentData());
            documentAttachmentService.storeBytes(
                    orgId, DocumentEntityType.PURCHASE_INVOICE, saved.getId(),
                    request.attachmentFileName() != null ? request.attachmentFileName() : saved.getInvoiceNumber() + ".pdf",
                    request.attachmentContentType(),
                    bytes, "INVOICE-ATT", null, null, "system");
        }
        log.info("Updated purchase invoice {} for org {}", saved.getInvoiceNumber(), orgId);

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public PurchaseInvoiceResponse postPurchaseInvoice(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        PurchaseInvoice invoice = purchaseInvoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase invoice not found with id: " + id));

        // Rule: Prevent duplicate posting
        if (invoice.getStatus() == PurchaseInvoiceStatus.POSTED) {
            throw new IllegalStateException("Purchase invoice " + invoice.getInvoiceNumber() + " is already posted");
        }

        // Serialize posts against the same GRN (check-then-write under row lock)
        GoodsReceipt grn = goodsReceiptRepository.findByIdAndOrganizationIdForUpdate(
                        invoice.getGoodsReceipt().getId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Goods receipt not found"));

        if (purchaseInvoiceRepository.existsByOrganizationIdAndGoodsReceiptIdAndStatusAndIdNot(
                orgId, grn.getId(), PurchaseInvoiceStatus.POSTED, id)) {
            throw new IllegalStateException("A posted purchase invoice already exists for goods receipt " + grn.getGrnNumber());
        }

        invoice.setStatus(PurchaseInvoiceStatus.POSTED);
        // Establish outstanding payable
        invoice.setOutstandingAmount(invoice.getTotalAmount().subtract(invoice.getPaidAmount()));

        PurchaseInvoice saved = purchaseInvoiceRepository.save(invoice);
        accountingPostingService.postPurchaseInvoice(saved);
        auditLogService.record(orgId, "FINANCE", "PURCHASE_INVOICE", saved.getId(), saved.getInvoiceNumber(),
                "POST", "Posted purchase invoice " + saved.getInvoiceNumber() + " total " + saved.getTotalAmount(),
                Map.of("status", "DRAFT"),
                Map.of("status", "POSTED", "totalAmount", saved.getTotalAmount(), "taxAmount", saved.getTaxAmount()));
        log.info("Posted purchase invoice {} establishing payable of {} for supplier {}",
                saved.getInvoiceNumber(), saved.getOutstandingAmount(), saved.getSupplier().getName());

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public void deletePurchaseInvoice(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        PurchaseInvoice invoice = purchaseInvoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase invoice not found with id: " + id));

        // Rule: Posted invoices cannot be deleted
        if (invoice.getStatus() == PurchaseInvoiceStatus.POSTED) {
            throw new IllegalStateException("Cannot delete a posted purchase invoice");
        }

        auditLogService.record(orgId, "FINANCE", "PURCHASE_INVOICE", invoice.getId(), invoice.getInvoiceNumber(),
                "DELETE", "Deleted draft purchase invoice " + invoice.getInvoiceNumber(),
                Map.of("status", invoice.getStatus().name()), null);
        purchaseInvoiceRepository.delete(invoice);
        log.info("Deleted draft purchase invoice {} for org {}", invoice.getInvoiceNumber(), orgId);
    }

    private void buildAndValidateItems(PurchaseInvoice invoice, GoodsReceipt grn, List<PurchaseInvoiceItemRequest> itemRequests) {
        if (itemRequests == null || itemRequests.isEmpty()) {
            throw new IllegalArgumentException("At least one invoice line item is required");
        }

        TaxCalculationService.OrgTaxContext taxCtx = taxCalculationService.resolveContext(
                invoice.getOrganization().getId(),
                invoice.getSupplier() != null ? invoice.getSupplier().getTaxId() : null);

        Map<Long, GoodsReceiptItem> grnItemMap = grn.getItems().stream()
                .collect(Collectors.toMap(GoodsReceiptItem::getId, item -> item));

        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal computedTaxTotal = BigDecimal.ZERO;

        for (PurchaseInvoiceItemRequest itemReq : itemRequests) {
            GoodsReceiptItem grnItem = grnItemMap.get(itemReq.goodsReceiptItemId());
            if (grnItem == null) {
                throw new IllegalArgumentException("Goods receipt item id " + itemReq.goodsReceiptItemId() + " does not belong to GRN " + grn.getGrnNumber());
            }

            if (itemReq.unitPrice() == null || itemReq.unitPrice().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Unit price cannot be negative for item: " + grnItem.getItem().getName());
            }

            PurchaseOrderItem poItem = grnItem.getPurchaseOrderItem();
            BigDecimal receivedQty = grnItem.getReceivedQuantity();
            BigDecimal unitPrice = itemReq.unitPrice().setScale(2, RoundingMode.HALF_UP);

            String requestedHsn = itemReq.hsnCode() != null
                    ? itemReq.hsnCode()
                    : (poItem != null ? poItem.getHsnCode() : null);
            String hsn = taxCalculationService.resolveHsnCode(requestedHsn, grnItem.getItem());

            BigDecimal requestedGst = itemReq.gstPercent() != null
                    ? itemReq.gstPercent()
                    : (poItem != null && poItem.getGstPercent() != null && poItem.getGstPercent().compareTo(BigDecimal.ZERO) > 0
                            ? poItem.getGstPercent()
                            : null);
            BigDecimal gstPct = taxCalculationService.resolveEffectiveGstPercent(requestedGst, grnItem.getItem(), taxCtx);

            BigDecimal discPct = null;
            BigDecimal discAmt = null;
            if (itemReq.discountPercent() != null || itemReq.discountAmount() != null) {
                discPct = itemReq.discountPercent();
                discAmt = itemReq.discountAmount();
            } else if (poItem != null) {
                if (poItem.getDiscountPercent() != null && poItem.getDiscountPercent().compareTo(BigDecimal.ZERO) > 0) {
                    discPct = poItem.getDiscountPercent();
                } else if (poItem.getDiscountAmount() != null && poItem.getDiscountAmount().compareTo(BigDecimal.ZERO) > 0
                        && poItem.getQuantity() != null && poItem.getQuantity().compareTo(BigDecimal.ZERO) > 0) {
                    discAmt = poItem.getDiscountAmount()
                            .multiply(receivedQty)
                            .divide(poItem.getQuantity(), 2, RoundingMode.HALF_UP);
                }
            }

            TaxCalculationService.LineCalculation calc = taxCalculationService.computeLine(
                    hsn, receivedQty, unitPrice, discPct, discAmt, gstPct, taxCtx.gstMode());

            PurchaseInvoiceItem invItem = PurchaseInvoiceItem.builder()
                    .goodsReceiptItem(grnItem)
                    .item(grnItem.getItem())
                    .unitOfMeasure(grnItem.getUnitOfMeasure())
                    .quantity(receivedQty)
                    .unitPrice(unitPrice)
                    .lineAmount(calc.taxableAmount())
                    .build();
            TaxCalculationService.applyToLine(invItem, calc);

            invoice.addItem(invItem);
            subtotal = subtotal.add(calc.taxableAmount());
            computedTaxTotal = computedTaxTotal.add(calc.taxAmount());
        }

        invoice.setSubtotal(subtotal.setScale(2, RoundingMode.HALF_UP));
        if (TaxCalculationService.shouldApplyServerLineTax(taxCtx, invoice.getItems())) {
            invoice.setTaxAmount(computedTaxTotal.setScale(2, RoundingMode.HALF_UP));
            invoice.setGstTotals(taxCalculationService.aggregateHeaderTotals(invoice.getItems(), taxCtx.gstMode()));
        } else {
            BigDecimal legacyTax = invoice.getTaxAmount() != null ? invoice.getTaxAmount().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
            invoice.setTaxAmount(legacyTax);
            GstHeaderTotals headerTotals = TaxCalculationService.splitLegacyFlatTax(
                    legacyTax, taxCtx.gstMode(),
                    invoice.getItems().stream()
                            .map(PurchaseInvoiceItem::getDiscountAmount)
                            .reduce(BigDecimal.ZERO, BigDecimal::add));
            invoice.setGstTotals(headerTotals);
        }

        BigDecimal totalAmount = invoice.getSubtotal().add(invoice.getTaxAmount()).setScale(2, RoundingMode.HALF_UP);
        invoice.setTotalAmount(totalAmount);
        invoice.setOutstandingAmount(totalAmount.subtract(invoice.getPaidAmount()));
    }

    private EligibleGrnResponse mapToEligibleGrnResponse(GoodsReceipt grn) {
        PurchaseOrder po = grn.getPurchaseOrder();
        TaxCalculationService.OrgTaxContext taxCtx = taxCalculationService.resolveContext(
                grn.getOrganization().getId(),
                po.getSupplier() != null ? po.getSupplier().getTaxId() : null);

        List<EligibleGrnItemResponse> items = grn.getItems().stream().map(item -> {
            PurchaseOrderItem poItem = item.getPurchaseOrderItem();
            BigDecimal defaultPrice = poItem != null ? poItem.getUnitPrice() : BigDecimal.ZERO;
            String hsn = taxCalculationService.resolveHsnCode(
                    poItem != null ? poItem.getHsnCode() : null, item.getItem());
            BigDecimal gstPct = taxCalculationService.resolveEffectiveGstPercent(
                    poItem != null && poItem.getGstPercent() != null && poItem.getGstPercent().compareTo(BigDecimal.ZERO) > 0
                            ? poItem.getGstPercent() : null,
                    item.getItem(), taxCtx);
            BigDecimal discPct = poItem != null && poItem.getDiscountPercent() != null
                    ? poItem.getDiscountPercent()
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            TaxCalculationService.LineCalculation calc = taxCalculationService.computeLine(
                    hsn, item.getReceivedQuantity(), defaultPrice, discPct, null, gstPct, taxCtx.gstMode());

            return new EligibleGrnItemResponse(
                    item.getId(),
                    poItem != null ? poItem.getId() : null,
                    item.getItem().getId(),
                    item.getItem().getItemCode(),
                    item.getItem().getName(),
                    item.getUnitOfMeasure(),
                    hsn,
                    item.getReceivedQuantity(),
                    defaultPrice,
                    calc.discountPercent(),
                    calc.gstPercent(),
                    calc.taxableAmount()
            );
        }).toList();

        return new EligibleGrnResponse(
                grn.getId(),
                grn.getGrnNumber(),
                po.getId(),
                po.getPoNumber(),
                po.getSupplier().getId(),
                po.getSupplier().getSupplierCode(),
                po.getSupplier().getName(),
                po.getSupplier().getTaxId(),
                po.getReceivingWarehouse().getId(),
                po.getReceivingWarehouse().getWarehouseCode(),
                po.getReceivingWarehouse().getName(),
                grn.getReceiptDate(),
                items
        );
    }

    private PurchaseInvoiceResponse mapToResponse(PurchaseInvoice invoice) {
        List<PurchaseInvoiceItemResponse> items = invoice.getItems().stream()
                .map(item -> new PurchaseInvoiceItemResponse(
                        item.getId(),
                        item.getGoodsReceiptItem().getId(),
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

        List<SupplierPaymentHistoryItemResponse> paymentHistory = supplierPaymentRepository
                .findByOrganizationIdAndPurchaseInvoiceIdAndStatusOrderByPaymentDateAscIdAsc(
                        invoice.getOrganization().getId(),
                        invoice.getId(),
                        SupplierPaymentStatus.POSTED)
                .stream()
                .map(p -> new SupplierPaymentHistoryItemResponse(
                        p.getId(),
                        p.getPaymentNumber(),
                        p.getPaymentDate(),
                        p.getPaymentMethod(),
                        p.getPaymentReference(),
                        p.getAmount()))
                .toList();

        GstHeaderTotals gst = invoice.getGstTotals() != null ? invoice.getGstTotals() : GstHeaderTotals.zero();
        List<HsnTaxSummaryResponse> hsnSummary = taxCalculationService.summarizeByHsn(invoice.getItems());

        return new PurchaseInvoiceResponse(
                invoice.getId(),
                invoice.getInvoiceNumber(),
                invoice.getSupplierInvoiceNumber(),
                invoice.getInvoiceDate(),
                invoice.getPaymentDueDate(),
                invoice.getGoodsReceipt().getId(),
                invoice.getGoodsReceipt().getGrnNumber(),
                invoice.getPurchaseOrder().getId(),
                invoice.getPurchaseOrder().getPoNumber(),
                invoice.getSupplier().getId(),
                invoice.getSupplier().getSupplierCode(),
                invoice.getSupplier().getName(),
                invoice.getSupplier().getTaxId(),
                invoice.getSubtotal(),
                gst.getDiscountAmount(),
                invoice.getTaxAmount(),
                gst.getCgstAmount(),
                gst.getSgstAmount(),
                gst.getIgstAmount(),
                gst.getGstMode(),
                hsnSummary,
                invoice.getTotalAmount(),
                invoice.getPaidAmount(),
                invoice.getOutstandingAmount(),
                derivePaymentStatus(invoice),
                paymentHistory,
                documentAttachmentService.findLatestMetadata(
                                invoice.getOrganization().getId(), DocumentEntityType.PURCHASE_INVOICE, invoice.getId())
                        .map(DocumentAttachment::getFileName)
                        .orElse(invoice.getAttachmentFileName()),
                documentAttachmentService.findLatestMetadata(
                                invoice.getOrganization().getId(), DocumentEntityType.PURCHASE_INVOICE, invoice.getId())
                        .map(DocumentAttachment::getContentType)
                        .orElse(invoice.getAttachmentContentType()),
                documentAttachmentService.countForEntity(
                                invoice.getOrganization().getId(), DocumentEntityType.PURCHASE_INVOICE, invoice.getId()) > 0
                        || (invoice.getAttachmentData() != null && !invoice.getAttachmentData().isBlank()),
                invoice.getNotes(),
                invoice.getStatus(),
                items.size(),
                items,
                invoice.getCreatedAt(),
                invoice.getUpdatedAt()
        );
    }

    private InvoicePaymentStatus derivePaymentStatus(PurchaseInvoice invoice) {
        BigDecimal paid = invoice.getPaidAmount() != null ? invoice.getPaidAmount() : BigDecimal.ZERO;
        BigDecimal outstanding = invoice.getOutstandingAmount() != null
                ? invoice.getOutstandingAmount()
                : invoice.getTotalAmount();
        if (paid.compareTo(BigDecimal.ZERO) <= 0) {
            return InvoicePaymentStatus.UNPAID;
        }
        if (outstanding.compareTo(BigDecimal.ZERO) <= 0) {
            return InvoicePaymentStatus.PAID;
        }
        return InvoicePaymentStatus.PARTIALLY_PAID;
    }

    @Override
    @Transactional(readOnly = true)
    public AttachmentData getAttachment(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        PurchaseInvoice invoice = purchaseInvoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase invoice not found with id: " + id));

        DocumentAttachmentService.LoadedBlob stored =
                documentAttachmentService.loadLatestForEntity(orgId, DocumentEntityType.PURCHASE_INVOICE, id);
        if (stored != null) {
            return new AttachmentData(stored.fileName(), stored.contentType(), stored.bytes());
        }

        if (invoice.getAttachmentData() == null || invoice.getAttachmentData().isBlank()) {
            throw new ResourceNotFoundException("No attachment found for invoice " + invoice.getInvoiceNumber());
        }

        byte[] bytes;
        try {
            String data = invoice.getAttachmentData();
            if (data.contains(",")) {
                data = data.substring(data.indexOf(",") + 1);
            }
            bytes = Base64.getDecoder().decode(data);
        } catch (Exception e) {
            bytes = invoice.getAttachmentData().getBytes();
        }

        String fileName = invoice.getAttachmentFileName() != null ? invoice.getAttachmentFileName() : "invoice-attachment";
        String contentType = invoice.getAttachmentContentType() != null ? invoice.getAttachmentContentType() : "application/octet-stream";

        return new AttachmentData(fileName, contentType, bytes);
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] generateInvoicePdf(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        PurchaseInvoice invoice = purchaseInvoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase invoice not found with id: " + id));

        Organization org = invoice.getOrganization();
        Supplier s = invoice.getSupplier();
        String currencyStr = LinearPdfBuilder.normalizeCurrencyCode(org.getBaseCurrency());
        InvoicePaymentStatus paymentStatus = derivePaymentStatus(invoice);
        String badgeStatus = invoice.getStatus() == PurchaseInvoiceStatus.POSTED
                ? paymentStatus.name()
                : invoice.getStatus().name();

        GstHeaderTotals gst = invoice.getGstTotals() != null ? invoice.getGstTotals() : GstHeaderTotals.zero();
        List<HsnTaxSummaryResponse> hsnSummary = taxCalculationService.summarizeByHsn(invoice.getItems());

        LinearPdfBuilder builder = LinearPdfBuilder.create("Purchase Invoice", invoice.getInvoiceNumber(), org.getName())
                .subtitle("Accounts Payable & Supplier Billing")
                .orgMeta(org.getCountry())
                .status(badgeStatus)
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Invoice Date", LinearPdfBuilder.formatDate(invoice.getInvoiceDate())),
                        LinearPdfBuilder.MetaField.mono("Payment Due", LinearPdfBuilder.formatDate(invoice.getPaymentDueDate())),
                        LinearPdfBuilder.MetaField.mono("Supplier Bill #", invoice.getSupplierInvoiceNumber()),
                        LinearPdfBuilder.MetaField.mono("PO / GRN", invoice.getPurchaseOrder().getPoNumber() + " / " + invoice.getGoodsReceipt().getGrnNumber())
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of(
                                "Supplier",
                                s.getName() + " (" + s.getSupplierCode() + ")",
                                s.getTaxId() != null && !s.getTaxId().isBlank() ? "Tax ID: " + s.getTaxId() : null,
                                s.getContactPerson() != null && !s.getContactPerson().isBlank() ? "Attn: " + s.getContactPerson() : null,
                                s.getEmail(),
                                s.getPhone(),
                                s.getAddress()
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Billed to",
                                org.getName(),
                                org.getCountry()
                        )
                )
                .heroCallout(
                        invoice.getOutstandingAmount().signum() <= 0
                                ? LinearPdfBuilder.formatMoney(invoice.getTotalAmount(), currencyStr) + " paid in full"
                                : LinearPdfBuilder.formatMoney(invoice.getOutstandingAmount(), currencyStr)
                                        + (invoice.getPaymentDueDate() != null ? " due " + LinearPdfBuilder.formatDate(invoice.getPaymentDueDate()) : " balance due")
                )
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 4f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("ITEM", 28f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("HSN", 10f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("QTY", 10f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("RATE", 13f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("DISC", 9f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("GST", 9f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("TOTAL", 17f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            int idx = 1;
                            for (PurchaseInvoiceItem item : invoice.getItems()) {
                                String hsn = item.getHsnCode() != null && !item.getHsnCode().isBlank()
                                        ? item.getHsnCode()
                                        : (item.getItem().getHsnCode() != null ? item.getItem().getHsnCode() : "—");
                                BigDecimal disc = item.getDiscountAmount() != null ? item.getDiscountAmount() : BigDecimal.ZERO;
                                BigDecimal gstPct = item.getGstPercent() != null ? item.getGstPercent() : BigDecimal.ZERO;
                                BigDecimal lineTotal = item.getLineTotal() != null && item.getLineTotal().signum() > 0
                                        ? item.getLineTotal()
                                        : item.getLineAmount();
                                writer.addRow(
                                        LinearPdfBuilder.muted(String.valueOf(idx++)),
                                        LinearPdfBuilder.item(item.getItem().getName(), item.getItem().getItemCode() + " · " + item.getUnitOfMeasure()),
                                        LinearPdfBuilder.mono(hsn),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatQty(item.getQuantity())),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(item.getUnitPrice(), currencyStr)),
                                        LinearPdfBuilder.num(disc.signum() > 0 ? LinearPdfBuilder.formatMoney(disc, currencyStr) : "—"),
                                        LinearPdfBuilder.num(gstPct.stripTrailingZeros().toPlainString() + "%"),
                                        LinearPdfBuilder.numBold(LinearPdfBuilder.formatMoney(lineTotal, currencyStr))
                                );
                            }
                        }
                );

        if (!hsnSummary.isEmpty()) {
            builder.sectionLabel("HSN / SAC Tax Summary")
                    .table(
                            List.of(
                                    new LinearPdfBuilder.ColumnSpec("HSN / SAC", 22f, LinearPdfBuilder.Align.LEFT),
                                    new LinearPdfBuilder.ColumnSpec("TAXABLE", 20f, LinearPdfBuilder.Align.RIGHT),
                                    new LinearPdfBuilder.ColumnSpec("GST %", 10f, LinearPdfBuilder.Align.RIGHT),
                                    new LinearPdfBuilder.ColumnSpec("CGST", 16f, LinearPdfBuilder.Align.RIGHT),
                                    new LinearPdfBuilder.ColumnSpec("SGST", 16f, LinearPdfBuilder.Align.RIGHT),
                                    new LinearPdfBuilder.ColumnSpec("IGST", 16f, LinearPdfBuilder.Align.RIGHT)
                            ),
                            writer -> {
                                for (HsnTaxSummaryResponse row : hsnSummary) {
                                    writer.addRow(
                                            LinearPdfBuilder.mono(row.hsnCode()),
                                            LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(row.taxableAmount(), currencyStr)),
                                            LinearPdfBuilder.num(row.gstPercent().stripTrailingZeros().toPlainString() + "%"),
                                            LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(row.cgstAmount(), currencyStr)),
                                            LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(row.sgstAmount(), currencyStr)),
                                            LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(row.igstAmount(), currencyStr))
                                    );
                                }
                            }
                    );
        }

        List<LinearPdfBuilder.TotalLine> totalLines = new ArrayList<>();
        if (gst.getDiscountAmount() != null && gst.getDiscountAmount().signum() > 0) {
            totalLines.add(LinearPdfBuilder.TotalLine.row("Discount", "-" + LinearPdfBuilder.formatMoney(gst.getDiscountAmount(), currencyStr)));
        }
        totalLines.add(LinearPdfBuilder.TotalLine.row("Taxable Subtotal", LinearPdfBuilder.formatMoney(invoice.getSubtotal(), currencyStr)));
        if (TaxCalculationService.MODE_INTERSTATE.equals(gst.getGstMode())) {
            totalLines.add(LinearPdfBuilder.TotalLine.row("IGST", LinearPdfBuilder.formatMoney(gst.getIgstAmount(), currencyStr)));
        } else if ((gst.getCgstAmount() != null && gst.getCgstAmount().signum() > 0)
                || (gst.getSgstAmount() != null && gst.getSgstAmount().signum() > 0)) {
            totalLines.add(LinearPdfBuilder.TotalLine.row("CGST", LinearPdfBuilder.formatMoney(gst.getCgstAmount(), currencyStr)));
            totalLines.add(LinearPdfBuilder.TotalLine.row("SGST", LinearPdfBuilder.formatMoney(gst.getSgstAmount(), currencyStr)));
        } else {
            totalLines.add(LinearPdfBuilder.TotalLine.row("Tax Amount", LinearPdfBuilder.formatMoney(invoice.getTaxAmount(), currencyStr)));
        }
        totalLines.add(LinearPdfBuilder.TotalLine.bold("Invoice Total", LinearPdfBuilder.formatMoney(invoice.getTotalAmount(), currencyStr)));
        totalLines.add(LinearPdfBuilder.TotalLine.row("Amount Paid", LinearPdfBuilder.formatMoney(invoice.getPaidAmount(), currencyStr)));
        totalLines.add(LinearPdfBuilder.TotalLine.grandTotal("Outstanding (" + currencyStr + ")", LinearPdfBuilder.formatMoney(invoice.getOutstandingAmount(), currencyStr)));

        return builder
                .notesAndTotals("Billing Notes", invoice.getNotes(), totalLines.toArray(new LinearPdfBuilder.TotalLine[0]))
                .build();
    }
}
