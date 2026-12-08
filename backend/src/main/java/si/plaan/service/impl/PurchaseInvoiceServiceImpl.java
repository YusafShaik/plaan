package si.plaan.service.impl;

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
import si.plaan.dto.request.CreatePurchaseInvoiceRequest;
import si.plaan.dto.request.PurchaseInvoiceItemRequest;
import si.plaan.dto.request.UpdatePurchaseInvoiceRequest;
import si.plaan.dto.response.*;
import si.plaan.entity.*;
import si.plaan.exception.ResourceNotFoundException;
import si.plaan.repository.*;
import si.plaan.service.PurchaseInvoiceService;
import si.plaan.util.LinearPdfBuilder;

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

        si.plaan.util.AttachmentLimits.validate(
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
                .attachmentData(request.attachmentData())
                .status(targetStatus)
                .paidAmount(BigDecimal.ZERO)
                .build();

        // 5. Build and validate invoice items from GRN items
        buildAndValidateItems(invoice, grn, request.items());

        PurchaseInvoice saved = purchaseInvoiceRepository.save(invoice);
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
            si.plaan.util.AttachmentLimits.validate(
                    request.attachmentFileName(), request.attachmentContentType(), request.attachmentData());
            invoice.setAttachmentFileName(request.attachmentFileName());
            invoice.setAttachmentContentType(request.attachmentContentType());
            invoice.setAttachmentData(request.attachmentData());
        }
        invoice.setStatus(targetStatus);

        // Clear and rebuild items
        invoice.clearItems();
        buildAndValidateItems(invoice, invoice.getGoodsReceipt(), request.items());

        PurchaseInvoice saved = purchaseInvoiceRepository.save(invoice);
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

        purchaseInvoiceRepository.delete(invoice);
        log.info("Deleted draft purchase invoice {} for org {}", invoice.getInvoiceNumber(), orgId);
    }

    private void buildAndValidateItems(PurchaseInvoice invoice, GoodsReceipt grn, List<PurchaseInvoiceItemRequest> itemRequests) {
        if (itemRequests == null || itemRequests.isEmpty()) {
            throw new IllegalArgumentException("At least one invoice line item is required");
        }

        Map<Long, GoodsReceiptItem> grnItemMap = grn.getItems().stream()
                .collect(Collectors.toMap(GoodsReceiptItem::getId, item -> item));

        BigDecimal subtotal = BigDecimal.ZERO;

        for (PurchaseInvoiceItemRequest itemReq : itemRequests) {
            GoodsReceiptItem grnItem = grnItemMap.get(itemReq.goodsReceiptItemId());
            if (grnItem == null) {
                throw new IllegalArgumentException("Goods receipt item id " + itemReq.goodsReceiptItemId() + " does not belong to GRN " + grn.getGrnNumber());
            }

            if (itemReq.unitPrice() == null || itemReq.unitPrice().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Unit price cannot be negative for item: " + grnItem.getItem().getName());
            }

            // Quantities cannot be changed; must equal actual received quantity
            BigDecimal receivedQty = grnItem.getReceivedQuantity();
            BigDecimal unitPrice = itemReq.unitPrice().setScale(2, RoundingMode.HALF_UP);
            BigDecimal lineAmount = receivedQty.multiply(unitPrice).setScale(2, RoundingMode.HALF_UP);

            PurchaseInvoiceItem invItem = PurchaseInvoiceItem.builder()
                    .goodsReceiptItem(grnItem)
                    .item(grnItem.getItem())
                    .unitOfMeasure(grnItem.getUnitOfMeasure())
                    .quantity(receivedQty)
                    .unitPrice(unitPrice)
                    .lineAmount(lineAmount)
                    .build();

            invoice.addItem(invItem);
            subtotal = subtotal.add(lineAmount);
        }

        invoice.setSubtotal(subtotal);
        BigDecimal totalAmount = subtotal.add(invoice.getTaxAmount()).setScale(2, RoundingMode.HALF_UP);
        invoice.setTotalAmount(totalAmount);
        invoice.setOutstandingAmount(totalAmount.subtract(invoice.getPaidAmount()));
    }

    private EligibleGrnResponse mapToEligibleGrnResponse(GoodsReceipt grn) {
        List<EligibleGrnItemResponse> items = grn.getItems().stream().map(item -> {
            BigDecimal defaultPrice = item.getPurchaseOrderItem() != null
                    ? item.getPurchaseOrderItem().getUnitPrice()
                    : BigDecimal.ZERO;
            BigDecimal lineAmount = item.getReceivedQuantity().multiply(defaultPrice).setScale(2, RoundingMode.HALF_UP);

            return new EligibleGrnItemResponse(
                    item.getId(),
                    item.getPurchaseOrderItem() != null ? item.getPurchaseOrderItem().getId() : null,
                    item.getItem().getId(),
                    item.getItem().getItemCode(),
                    item.getItem().getName(),
                    item.getUnitOfMeasure(),
                    item.getReceivedQuantity(),
                    defaultPrice,
                    lineAmount
            );
        }).toList();

        PurchaseOrder po = grn.getPurchaseOrder();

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
                        item.getQuantity(),
                        item.getUnitPrice(),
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
                invoice.getTaxAmount(),
                invoice.getTotalAmount(),
                invoice.getPaidAmount(),
                invoice.getOutstandingAmount(),
                derivePaymentStatus(invoice),
                paymentHistory,
                invoice.getAttachmentFileName(),
                invoice.getAttachmentContentType(),
                invoice.getAttachmentData() != null && !invoice.getAttachmentData().isBlank(),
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
        String currencyStr = org.getBaseCurrency() != null ? org.getBaseCurrency() : "INR";
        InvoicePaymentStatus paymentStatus = derivePaymentStatus(invoice);
        String badgeStatus = invoice.getStatus() == PurchaseInvoiceStatus.POSTED
                ? paymentStatus.name()
                : invoice.getStatus().name();

        return LinearPdfBuilder.create("Purchase Invoice", invoice.getInvoiceNumber(), org.getName())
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
                                "Supplier / Vendor",
                                s.getName() + " (" + s.getSupplierCode() + ")",
                                s.getTaxId() != null && !s.getTaxId().isBlank() ? "Tax ID: " + s.getTaxId() : null,
                                s.getContactPerson() != null && !s.getContactPerson().isBlank() ? "Attn: " + s.getContactPerson() : null,
                                s.getEmail(),
                                s.getPhone(),
                                s.getAddress()
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Billed Organization",
                                org.getName(),
                                org.getCountry(),
                                "Document Status: " + LinearPdfBuilder.humanizeStatus(invoice.getStatus().name()),
                                "Payment Status: " + LinearPdfBuilder.humanizeStatus(paymentStatus.name())
                        )
                )
                .heroCallout(
                        LinearPdfBuilder.formatMoney(invoice.getOutstandingAmount(), currencyStr) + " " + currencyStr
                                + (invoice.getPaymentDueDate() != null ? " due " + LinearPdfBuilder.formatDate(invoice.getPaymentDueDate()) : " balance due")
                )
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 6f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("ITEM", 42f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("UOM", 10f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("QTY", 12f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("UNIT PRICE", 15f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("AMOUNT", 15f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            int idx = 1;
                            for (PurchaseInvoiceItem item : invoice.getItems()) {
                                writer.addRow(
                                        LinearPdfBuilder.muted(String.valueOf(idx++)),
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
                        "Billing Notes",
                        invoice.getNotes(),
                        LinearPdfBuilder.TotalLine.row("Subtotal", LinearPdfBuilder.formatMoney(invoice.getSubtotal(), currencyStr)),
                        LinearPdfBuilder.TotalLine.row("Tax Amount", LinearPdfBuilder.formatMoney(invoice.getTaxAmount(), currencyStr)),
                        LinearPdfBuilder.TotalLine.bold("Invoice Total", LinearPdfBuilder.formatMoney(invoice.getTotalAmount(), currencyStr)),
                        LinearPdfBuilder.TotalLine.row("Amount Paid", LinearPdfBuilder.formatMoney(invoice.getPaidAmount(), currencyStr)),
                        LinearPdfBuilder.TotalLine.grandTotal("Outstanding (" + currencyStr + ")", LinearPdfBuilder.formatMoney(invoice.getOutstandingAmount(), currencyStr))
                )
                .signatures("Verified By", "Authorized Signatory")
                .build();
    }
}
