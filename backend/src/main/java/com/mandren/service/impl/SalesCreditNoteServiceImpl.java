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
import com.mandren.dto.request.CreateSalesCreditNoteRequest;
import com.mandren.dto.request.SalesCreditNoteItemRequest;
import com.mandren.dto.request.UpdateSalesCreditNoteRequest;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.AccountingPostingService;
import com.mandren.service.InventoryValuationService;
import com.mandren.service.SalesCreditNoteService;
import com.mandren.service.TaxCalculationService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SalesCreditNoteServiceImpl implements SalesCreditNoteService {

    private final SalesCreditNoteRepository salesCreditNoteRepository;
    private final SalesCreditNoteItemRepository salesCreditNoteItemRepository;
    private final SalesInvoiceRepository salesInvoiceRepository;
    private final OrganizationRepository organizationRepository;
    private final WarehouseRepository warehouseRepository;
    private final StockMovementRepository stockMovementRepository;
    private final TaxCalculationService taxCalculationService;
    private final InventoryValuationService inventoryValuationService;
    private final AccountingPostingService accountingPostingService;

    private static final String SCN_PREFIX = "SCN-";

    @Override
    @Transactional(readOnly = true)
    public PageResponse<SalesCreditNoteResponse> getCreditNotes(
            Long orgId, String search, SalesCreditNoteStatus status, Pageable pageable) {
        requireOrg(orgId);

        Specification<SalesCreditNote> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("creditNoteNumber")), pattern),
                        cb.like(cb.lower(root.get("salesInvoice").get("invoiceNumber")), pattern),
                        cb.like(cb.lower(root.get("customer").get("name")), pattern),
                        cb.like(cb.lower(root.get("reason")), pattern)
                ));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<SalesCreditNote> page = salesCreditNoteRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::mapToResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public SalesCreditNoteResponse getCreditNoteById(Long orgId, Long id) {
        requireOrg(orgId);
        return mapToResponse(salesCreditNoteRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales credit note not found with id: " + id)));
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextCreditNoteNumber(Long orgId) {
        requireOrg(orgId);
        int maxNum = salesCreditNoteRepository.findMaxCreditNoteNumberByOrganizationId(orgId);
        return String.format("%s%03d", SCN_PREFIX, maxNum + 1);
    }

    @Override
    @Transactional(readOnly = true)
    public List<EligibleCreditInvoiceResponse> getEligibleInvoices(Long orgId) {
        requireOrg(orgId);
        Specification<SalesInvoice> spec = (root, query, cb) -> cb.and(
                cb.equal(root.get("organization").get("id"), orgId),
                cb.equal(root.get("status"), SalesInvoiceStatus.POSTED),
                cb.greaterThan(root.get("outstandingAmount"), BigDecimal.ZERO)
        );
        return salesInvoiceRepository.findAll(spec, Sort.by(Sort.Direction.DESC, "createdAt"))
                .stream()
                .map(inv -> mapToEligibleInvoice(inv, null))
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public EligibleCreditInvoiceResponse getInvoiceDetailsForCredit(Long orgId, Long invoiceId) {
        requireOrg(orgId);
        SalesInvoice invoice = salesInvoiceRepository.findByIdAndOrganizationId(invoiceId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales invoice not found with id: " + invoiceId));
        validateEligibleInvoice(invoice);
        return mapToEligibleInvoice(invoice, null);
    }

    @Override
    @Transactional
    public SalesCreditNoteResponse createCreditNote(Long orgId, CreateSalesCreditNoteRequest request) {
        requireOrg(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        SalesInvoice invoice = salesInvoiceRepository.findByIdAndOrganizationId(request.salesInvoiceId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Sales invoice not found with id: " + request.salesInvoiceId()));
        validateEligibleInvoice(invoice);

        String creditNoteNumber = request.creditNoteNumber() != null && !request.creditNoteNumber().isBlank()
                ? request.creditNoteNumber().trim().toUpperCase()
                : getNextCreditNoteNumber(orgId);
        if (salesCreditNoteRepository.existsByOrganizationIdAndCreditNoteNumberIgnoreCase(orgId, creditNoteNumber)) {
            throw new IllegalArgumentException(
                    "Credit note number '" + creditNoteNumber + "' already exists in this organization");
        }

        SalesCreditNoteStatus targetStatus =
                request.status() != null ? request.status() : SalesCreditNoteStatus.DRAFT;

        SalesCreditNote note = SalesCreditNote.builder()
                .organization(org)
                .creditNoteNumber(creditNoteNumber)
                .creditNoteDate(request.creditNoteDate())
                .salesInvoice(invoice)
                .customer(invoice.getCustomer())
                .amount(BigDecimal.ZERO)
                .reason(trimToNull(request.reason()))
                .notes(trimToNull(request.notes()))
                .receiveStock(Boolean.valueOf(request.receiveStock()))
                .status(SalesCreditNoteStatus.DRAFT)
                .build();

        applyLinesAndWarehouse(orgId, note, invoice, request.items(), request.receiveStock(), request.warehouseId(), null);

        SalesCreditNote saved = salesCreditNoteRepository.save(note);
        if (targetStatus == SalesCreditNoteStatus.POSTED) {
            return applyPost(orgId, saved);
        }
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SalesCreditNoteResponse updateCreditNote(Long orgId, Long id, UpdateSalesCreditNoteRequest request) {
        requireOrg(orgId);
        SalesCreditNote note = salesCreditNoteRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales credit note not found with id: " + id));
        if (note.getStatus() == SalesCreditNoteStatus.POSTED) {
            throw new IllegalStateException("Cannot edit a posted sales credit note");
        }

        SalesInvoice invoice = salesInvoiceRepository.findByIdAndOrganizationId(
                        note.getSalesInvoice().getId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales invoice not found"));
        validateEligibleInvoice(invoice);

        note.setCreditNoteDate(request.creditNoteDate());
        note.setReason(trimToNull(request.reason()));
        note.setNotes(trimToNull(request.notes()));
        note.setReceiveStock(Boolean.valueOf(request.receiveStock()));
        note.clearItems();
        applyLinesAndWarehouse(orgId, note, invoice, request.items(), request.receiveStock(), request.warehouseId(), id);

        SalesCreditNoteStatus targetStatus =
                request.status() != null ? request.status() : note.getStatus();
        SalesCreditNote saved = salesCreditNoteRepository.save(note);
        if (targetStatus == SalesCreditNoteStatus.POSTED) {
            return applyPost(orgId, saved);
        }
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SalesCreditNoteResponse postCreditNote(Long orgId, Long id) {
        requireOrg(orgId);
        SalesCreditNote note = salesCreditNoteRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales credit note not found with id: " + id));
        return applyPost(orgId, note);
    }

    @Override
    @Transactional
    public void deleteCreditNote(Long orgId, Long id) {
        requireOrg(orgId);
        SalesCreditNote note = salesCreditNoteRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales credit note not found with id: " + id));
        if (note.getStatus() == SalesCreditNoteStatus.POSTED) {
            throw new IllegalStateException("Cannot delete a posted sales credit note");
        }
        salesCreditNoteRepository.delete(note);
    }

    private void applyLinesAndWarehouse(
            Long orgId,
            SalesCreditNote note,
            SalesInvoice invoice,
            List<SalesCreditNoteItemRequest> itemRequests,
            boolean receiveStock,
            Long warehouseId,
            Long excludeCreditNoteId) {

        if (itemRequests == null || itemRequests.isEmpty()) {
            throw new IllegalArgumentException("At least one return line is required");
        }

        Map<Long, SalesInvoiceItem> invoiceItemsById = new HashMap<>();
        for (SalesInvoiceItem invItem : invoice.getItems()) {
            invoiceItemsById.put(invItem.getId(), invItem);
        }

        TaxCalculationService.OrgTaxContext taxCtx = taxCalculationService.resolveContext(
                orgId, invoice.getCustomer() != null ? invoice.getCustomer().getTaxId() : null);
        String gstMode = invoice.getGstTotals() != null && invoice.getGstTotals().getGstMode() != null
                ? invoice.getGstTotals().getGstMode()
                : taxCtx.gstMode();

        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal taxTotal = BigDecimal.ZERO;
        BigDecimal amount = BigDecimal.ZERO;
        for (SalesCreditNoteItemRequest req : itemRequests) {
            SalesInvoiceItem invItem = invoiceItemsById.get(req.salesInvoiceItemId());
            if (invItem == null) {
                throw new IllegalArgumentException(
                        "Invoice line " + req.salesInvoiceItemId() + " does not belong to invoice "
                                + invoice.getInvoiceNumber());
            }
            if (invItem.getItem() == null) {
                throw new IllegalArgumentException("Use an amount-based credit for a milestone invoice");
            }

            BigDecimal qty = req.quantity().setScale(3, RoundingMode.HALF_UP);
            if (qty.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Return quantity must be greater than zero");
            }

            BigDecimal previouslyReturned = salesCreditNoteItemRepository
                    .sumPostedReturnedQuantity(invItem.getId(), excludeCreditNoteId);
            BigDecimal returnable = invItem.getQuantity().subtract(previouslyReturned);
            if (qty.compareTo(returnable) > 0) {
                throw new IllegalArgumentException(
                        "Cannot return more than " + returnable.stripTrailingZeros().toPlainString()
                                + " " + invItem.getUnitOfMeasure() + " for "
                                + invItem.getItem().getName());
            }

            String hsn = taxCalculationService.resolveHsnCode(invItem.getHsnCode(), invItem.getItem());
            BigDecimal gstPct = invItem.getGstPercent() != null ? invItem.getGstPercent() : BigDecimal.ZERO;
            BigDecimal discPct = invItem.getDiscountPercent() != null && invItem.getDiscountPercent().compareTo(BigDecimal.ZERO) > 0
                    ? invItem.getDiscountPercent()
                    : null;
            BigDecimal discAmt = null;
            if (discPct == null && invItem.getDiscountAmount() != null && invItem.getDiscountAmount().compareTo(BigDecimal.ZERO) > 0
                    && invItem.getQuantity() != null && invItem.getQuantity().compareTo(BigDecimal.ZERO) > 0) {
                discAmt = invItem.getDiscountAmount()
                        .multiply(qty)
                        .divide(invItem.getQuantity(), 2, RoundingMode.HALF_UP);
            }

            TaxCalculationService.LineCalculation calc = taxCalculationService.computeLine(
                    hsn, qty, invItem.getUnitPrice(), discPct, discAmt, gstPct, gstMode);

            SalesCreditNoteItem cnItem = SalesCreditNoteItem.builder()
                    .salesInvoiceItem(invItem)
                    .item(invItem.getItem())
                    .unitOfMeasure(invItem.getUnitOfMeasure())
                    .quantity(qty)
                    .unitPrice(invItem.getUnitPrice())
                    .lineAmount(calc.taxableAmount())
                    .build();
            TaxCalculationService.applyToLine(cnItem, calc);

            subtotal = subtotal.add(calc.taxableAmount());
            taxTotal = taxTotal.add(calc.taxAmount());
            amount = amount.add(calc.lineTotal());
            note.addItem(cnItem);
        }

        amount = amount.setScale(2, RoundingMode.HALF_UP);
        validateAmount(amount, invoice.getOutstandingAmount());
        note.setSubtotal(subtotal.setScale(2, RoundingMode.HALF_UP));
        note.setTaxAmount(taxTotal.setScale(2, RoundingMode.HALF_UP));
        note.setGstTotals(taxCalculationService.aggregateHeaderTotals(note.getItems(), gstMode));
        note.setAmount(amount);

        if (receiveStock) {
            Warehouse warehouse = resolveWarehouse(orgId, invoice, warehouseId);
            note.setWarehouse(warehouse);
        } else {
            note.setWarehouse(null);
        }
    }

    private Warehouse resolveWarehouse(Long orgId, SalesInvoice invoice, Long warehouseId) {
        if (warehouseId != null) {
            return warehouseRepository.findByIdAndOrganizationId(warehouseId, orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + warehouseId));
        }
        Warehouse fromDispatch = invoice.getDispatchOrder() != null
                ? invoice.getDispatchOrder().getDispatchWarehouse()
                : null;
        if (fromDispatch == null) {
            throw new IllegalArgumentException("Warehouse is required when receiving stock on a credit note");
        }
        return fromDispatch;
    }

    private SalesCreditNoteResponse applyPost(Long orgId, SalesCreditNote note) {
        if (note.getStatus() == SalesCreditNoteStatus.POSTED) {
            throw new IllegalStateException("Credit note " + note.getCreditNoteNumber() + " is already posted");
        }
        if (note.getItems() == null || note.getItems().isEmpty()) {
            throw new IllegalStateException("Cannot post a credit note with no lines");
        }

        SalesInvoice invoice = salesInvoiceRepository.findByIdAndOrganizationId(
                        note.getSalesInvoice().getId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales invoice not found"));
        validateEligibleInvoice(invoice);
        validateAmount(note.getAmount(), invoice.getOutstandingAmount());

        // Re-validate returnable qty at post time
        for (SalesCreditNoteItem line : note.getItems()) {
            BigDecimal previouslyReturned = salesCreditNoteItemRepository
                    .sumPostedReturnedQuantity(line.getSalesInvoiceItem().getId(), note.getId());
            BigDecimal returnable = line.getSalesInvoiceItem().getQuantity().subtract(previouslyReturned);
            if (line.getQuantity().compareTo(returnable) > 0) {
                throw new IllegalStateException(
                        "Return quantity for " + line.getItem().getName()
                                + " exceeds remaining returnable quantity");
            }
        }

        BigDecimal credited = invoice.getCreditedAmount() != null ? invoice.getCreditedAmount() : BigDecimal.ZERO;
        BigDecimal received = invoice.getReceivedAmount() != null ? invoice.getReceivedAmount() : BigDecimal.ZERO;
        BigDecimal newCredited = credited.add(note.getAmount()).setScale(2, RoundingMode.HALF_UP);
        BigDecimal newOutstanding = invoice.getTotalAmount().subtract(received).subtract(newCredited)
                .setScale(2, RoundingMode.HALF_UP);
        if (newOutstanding.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalStateException("Credit note would over-credit invoice " + invoice.getInvoiceNumber());
        }

        invoice.setCreditedAmount(newCredited);
        invoice.setOutstandingAmount(newOutstanding);
        salesInvoiceRepository.save(invoice);

        if (Boolean.TRUE.equals(note.getReceiveStock())) {
            Warehouse warehouse = note.getWarehouse();
            if (warehouse == null) {
                warehouse = resolveWarehouse(orgId, invoice, null);
                note.setWarehouse(warehouse);
            }
            for (SalesCreditNoteItem line : note.getItems()) {
                if (line.getQuantity().compareTo(BigDecimal.ZERO) <= 0) continue;
                BigDecimal returnCost = inventoryValuationService.getCurrentWeightedUnitCost(
                        orgId, line.getItem().getId(), warehouse.getId());
                if (returnCost.compareTo(BigDecimal.ZERO) == 0) {
                    returnCost = stockMovementRepository.findByDispatchOrderIdOrderByCreatedAtDesc(invoice.getDispatchOrder().getId())
                            .stream()
                            .filter(m -> m.getItem().getId().equals(line.getItem().getId())
                                    && m.getUnitCost() != null && m.getUnitCost().compareTo(BigDecimal.ZERO) > 0)
                            .map(StockMovement::getUnitCost)
                            .findFirst()
                            .orElse(BigDecimal.ZERO);
                }
                inventoryValuationService.recordInbound(StockMovement.builder()
                        .organization(note.getOrganization())
                        .salesCreditNote(note)
                        .salesOrder(invoice.getSalesOrder())
                        .dispatchOrder(invoice.getDispatchOrder())
                        .item(line.getItem())
                        .warehouse(warehouse)
                        .movementType("SALES_RETURN")
                        .quantity(line.getQuantity())
                        .unitOfMeasure(line.getUnitOfMeasure())
                        .movementDate(note.getCreditNoteDate())
                        .referenceNumber(note.getCreditNoteNumber())
                        .build(), returnCost);
            }
        }

        note.setStatus(SalesCreditNoteStatus.POSTED);
        SalesCreditNote saved = salesCreditNoteRepository.save(note);
        accountingPostingService.postSalesCreditNote(saved);
        log.info("Posted sales credit note {} of {} against {}; outstanding {}; receiveStock={}",
                saved.getCreditNoteNumber(), saved.getAmount(), invoice.getInvoiceNumber(),
                newOutstanding, Boolean.TRUE.equals(saved.getReceiveStock()));
        return mapToResponse(saved);
    }

    private void validateEligibleInvoice(SalesInvoice invoice) {
        if (invoice.getStatus() != SalesInvoiceStatus.POSTED) {
            throw new IllegalArgumentException(
                    "Only posted sales invoices can be credited. Status is " + invoice.getStatus());
        }
        if (invoice.getOutstandingAmount() == null
                || invoice.getOutstandingAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalStateException(
                    "Sales invoice " + invoice.getInvoiceNumber() + " has no outstanding receivable");
        }
    }

    private void validateAmount(BigDecimal amount, BigDecimal outstanding) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Credit amount must be greater than zero");
        }
        if (amount.compareTo(outstanding) > 0) {
            throw new IllegalArgumentException(
                    "Credit amount cannot exceed outstanding receivable of ₹" + outstanding.toPlainString());
        }
    }

    private EligibleCreditInvoiceResponse mapToEligibleInvoice(SalesInvoice invoice, Long excludeCreditNoteId) {
        Warehouse wh = invoice.getDispatchOrder() != null
                ? invoice.getDispatchOrder().getDispatchWarehouse()
                : null;

        List<EligibleCreditInvoiceItemResponse> items = invoice.getItems().stream()
                .filter(invItem -> invItem.getItem() != null)
                .map(invItem -> {
                    BigDecimal previouslyReturned = salesCreditNoteItemRepository
                            .sumPostedReturnedQuantity(invItem.getId(), excludeCreditNoteId);
                    BigDecimal returnable = invItem.getQuantity().subtract(previouslyReturned);
                    if (returnable.compareTo(BigDecimal.ZERO) < 0) {
                        returnable = BigDecimal.ZERO;
                    }
                    return new EligibleCreditInvoiceItemResponse(
                            invItem.getId(),
                            invItem.getItem().getId(),
                            invItem.getItem().getItemCode(),
                            invItem.getItem().getName(),
                            invItem.getUnitOfMeasure(),
                            invItem.getQuantity(),
                            previouslyReturned,
                            returnable,
                            invItem.getUnitPrice(),
                            invItem.getLineAmount()
                    );
                })
                .filter(i -> i.returnableQuantity().compareTo(BigDecimal.ZERO) > 0)
                .toList();

        return new EligibleCreditInvoiceResponse(
                invoice.getId(),
                invoice.getInvoiceNumber(),
                invoice.getInvoiceDate(),
                invoice.getCustomer().getId(),
                invoice.getCustomer().getCustomerCode(),
                invoice.getCustomer().getName(),
                invoice.getTotalAmount(),
                invoice.getReceivedAmount(),
                invoice.getOutstandingAmount(),
                wh != null ? wh.getId() : null,
                wh != null ? wh.getWarehouseCode() : null,
                wh != null ? wh.getName() : null,
                items
        );
    }

    private SalesCreditNoteResponse mapToResponse(SalesCreditNote note) {
        SalesInvoice invoice = note.getSalesInvoice();
        BigDecimal credited = invoice.getCreditedAmount() != null ? invoice.getCreditedAmount() : BigDecimal.ZERO;
        BigDecimal previouslyCredited = note.getStatus() == SalesCreditNoteStatus.POSTED
                ? credited.subtract(note.getAmount()).max(BigDecimal.ZERO)
                : credited;

        List<SalesCreditNoteItemResponse> items = note.getItems() == null ? List.of() : note.getItems().stream()
                .map(i -> new SalesCreditNoteItemResponse(
                        i.getId(),
                        i.getSalesInvoiceItem().getId(),
                        i.getItem().getId(),
                        i.getItem().getItemCode(),
                        i.getItem().getName(),
                        i.getUnitOfMeasure(),
                        i.getHsnCode() != null ? i.getHsnCode() : i.getItem().getHsnCode(),
                        i.getQuantity(),
                        i.getUnitPrice(),
                        i.getDiscountPercent(),
                        i.getDiscountAmount(),
                        i.getTaxableAmount(),
                        i.getGstPercent(),
                        i.getCgstAmount(),
                        i.getSgstAmount(),
                        i.getIgstAmount(),
                        i.getLineTotal(),
                        i.getLineAmount()
                ))
                .toList();

        GstHeaderTotals gst = note.getGstTotals() != null ? note.getGstTotals() : GstHeaderTotals.zero();
        List<HsnTaxSummaryResponse> hsnSummary = taxCalculationService.summarizeByHsn(note.getItems());

        Warehouse wh = note.getWarehouse();
        return new SalesCreditNoteResponse(
                note.getId(),
                note.getCreditNoteNumber(),
                note.getCreditNoteDate(),
                invoice.getId(),
                invoice.getInvoiceNumber(),
                note.getCustomer().getId(),
                note.getCustomer().getCustomerCode(),
                note.getCustomer().getName(),
                invoice.getTotalAmount(),
                previouslyCredited,
                invoice.getOutstandingAmount(),
                note.getSubtotal(),
                gst.getDiscountAmount(),
                note.getTaxAmount(),
                gst.getCgstAmount(),
                gst.getSgstAmount(),
                gst.getIgstAmount(),
                gst.getGstMode(),
                hsnSummary,
                note.getAmount(),
                Boolean.TRUE.equals(note.getReceiveStock()),
                wh != null ? wh.getId() : null,
                wh != null ? wh.getWarehouseCode() : null,
                wh != null ? wh.getName() : null,
                note.getReason(),
                note.getNotes(),
                note.getStatus(),
                items,
                note.getCreatedAt(),
                note.getUpdatedAt()
        );
    }

    private void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
