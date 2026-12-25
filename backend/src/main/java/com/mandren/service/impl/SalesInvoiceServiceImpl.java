package com.mandren.service.impl;

import jakarta.persistence.criteria.JoinType;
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
import com.mandren.dto.request.CreateSalesInvoiceRequest;
import com.mandren.dto.request.SalesInvoiceItemRequest;
import com.mandren.dto.request.UpdateSalesInvoiceRequest;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.CustomerReceiptRepository;
import com.mandren.repository.DispatchOrderRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.SalesInvoiceRepository;
import com.mandren.service.AccountingPostingService;
import com.mandren.service.SalesInvoiceService;
import com.mandren.service.TaxCalculationService;
import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SalesInvoiceServiceImpl implements SalesInvoiceService {

    private final SalesInvoiceRepository salesInvoiceRepository;
    private final DispatchOrderRepository dispatchOrderRepository;
    private final OrganizationRepository organizationRepository;
    private final CustomerReceiptRepository customerReceiptRepository;
    private final TaxCalculationService taxCalculationService;
    private final AccountingPostingService accountingPostingService;
    private final com.mandren.service.AuditLogService auditLogService;

    private static final String SI_PREFIX = "SI-";

    @Override
    @Transactional(readOnly = true)
    public PageResponse<SalesInvoiceResponse> getSalesInvoices(
            Long orgId,
            String search,
            SalesInvoiceStatus status,
            Pageable pageable) {
        requireOrg(orgId);

        Specification<SalesInvoice> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                Predicate invNumLike = cb.like(cb.lower(root.get("invoiceNumber")), pattern);
                Predicate customerLike = cb.like(cb.lower(root.get("customer").get("name")), pattern);
                Predicate dispatchLike = cb.like(cb.lower(root.join("dispatchOrder", JoinType.LEFT).get("dispatchNumber")), pattern);
                Predicate soLike = cb.like(cb.lower(root.join("salesOrder", JoinType.LEFT).get("orderNumber")), pattern);
                predicates.add(cb.or(invNumLike, customerLike, dispatchLike, soLike));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<SalesInvoice> page = salesInvoiceRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::mapToResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public SalesInvoiceResponse getSalesInvoiceById(Long orgId, Long id) {
        requireOrg(orgId);
        SalesInvoice invoice = salesInvoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales invoice not found with id: " + id));
        return mapToResponse(invoice);
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextInvoiceNumber(Long orgId) {
        requireOrg(orgId);
        int maxNum = salesInvoiceRepository.findMaxInvoiceNumberByOrganizationId(orgId);
        return String.format("%s%03d", SI_PREFIX, maxNum + 1);
    }

    @Override
    @Transactional(readOnly = true)
    public List<EligibleDispatchResponse> getEligibleDispatches(Long orgId) {
        requireOrg(orgId);

        Specification<DispatchOrder> spec = (root, query, cb) -> cb.and(
                cb.equal(root.get("organization").get("id"), orgId),
                cb.equal(root.get("status"), DispatchOrderStatus.POSTED)
        );

        List<DispatchOrder> postedDispatches = dispatchOrderRepository.findAll(
                spec, Sort.by(Sort.Direction.DESC, "createdAt"));

        // Rule: Only 1 posted sales invoice per Dispatch in V1
        return postedDispatches.stream()
                .filter(dispatch -> !salesInvoiceRepository.existsByOrganizationIdAndDispatchOrderIdAndStatus(
                        orgId, dispatch.getId(), SalesInvoiceStatus.POSTED))
                .map(this::mapToEligibleDispatchResponse)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public EligibleDispatchResponse getDispatchDetailsForInvoice(Long orgId, Long dispatchId) {
        requireOrg(orgId);
        DispatchOrder dispatch = dispatchOrderRepository.findByIdAndOrganizationIdWithItems(dispatchId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Dispatch not found with id: " + dispatchId));

        if (dispatch.getStatus() != DispatchOrderStatus.POSTED) {
            throw new IllegalArgumentException(
                    "Only posted Dispatch documents can be selected for sales invoices. Dispatch status is "
                            + dispatch.getStatus());
        }

        if (salesInvoiceRepository.existsByOrganizationIdAndDispatchOrderIdAndStatus(
                orgId, dispatchId, SalesInvoiceStatus.POSTED)) {
            throw new IllegalStateException(
                    "A posted sales invoice already exists for dispatch " + dispatch.getDispatchNumber());
        }

        return mapToEligibleDispatchResponse(dispatch);
    }

    @Override
    @Transactional(readOnly = true)
    public SalesInvoiceSummaryResponse getSummary(Long orgId) {
        requireOrg(orgId);

        long total = salesInvoiceRepository.countByOrganizationId(orgId);
        long draft = salesInvoiceRepository.countByOrganizationIdAndStatus(orgId, SalesInvoiceStatus.DRAFT);
        long posted = salesInvoiceRepository.countByOrganizationIdAndStatus(orgId, SalesInvoiceStatus.POSTED);
        BigDecimal totalReceivable = salesInvoiceRepository.sumTotalReceivableByOrganizationId(orgId);
        BigDecimal outstandingReceivable = salesInvoiceRepository.sumOutstandingReceivableByOrganizationId(orgId);

        return new SalesInvoiceSummaryResponse(total, draft, posted, totalReceivable, outstandingReceivable);
    }

    @Override
    @Transactional
    public SalesInvoiceResponse createSalesInvoice(Long orgId, CreateSalesInvoiceRequest request) {
        requireOrg(orgId);

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        SalesInvoiceStatus targetStatusEarly = request.status() != null ? request.status() : SalesInvoiceStatus.DRAFT;
        DispatchOrder dispatch = (targetStatusEarly == SalesInvoiceStatus.POSTED
                ? dispatchOrderRepository.findByIdAndOrganizationIdWithItemsForUpdate(request.dispatchOrderId(), orgId)
                : dispatchOrderRepository.findByIdAndOrganizationIdWithItems(request.dispatchOrderId(), orgId))
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Dispatch not found with id: " + request.dispatchOrderId()));

        if (dispatch.getStatus() != DispatchOrderStatus.POSTED) {
            throw new IllegalArgumentException(
                    "Only posted Dispatch documents can be selected for sales invoices. Dispatch "
                            + dispatch.getDispatchNumber() + " status is " + dispatch.getStatus());
        }

        if (salesInvoiceRepository.existsByOrganizationIdAndDispatchOrderIdAndStatus(
                orgId, dispatch.getId(), SalesInvoiceStatus.POSTED)) {
            throw new IllegalStateException(
                    "A posted sales invoice already exists for dispatch " + dispatch.getDispatchNumber());
        }

        SalesOrder salesOrder = dispatch.getSalesOrder();
        Customer customer = dispatch.getCustomer();

        String finalInvoiceNumber;
        if (request.invoiceNumber() != null && !request.invoiceNumber().trim().isBlank()) {
            finalInvoiceNumber = request.invoiceNumber().trim().toUpperCase();
        } else {
            finalInvoiceNumber = getNextInvoiceNumber(orgId);
        }

        if (salesInvoiceRepository.existsByOrganizationIdAndInvoiceNumberIgnoreCase(orgId, finalInvoiceNumber)) {
            throw new IllegalArgumentException(
                    "Sales invoice number '" + finalInvoiceNumber + "' already exists in this organization");
        }

        BigDecimal taxAmount = request.taxAmount() != null ? request.taxAmount() : BigDecimal.ZERO;
        if (taxAmount.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Tax amount cannot be negative");
        }

        SalesInvoiceStatus targetStatus = targetStatusEarly;

        SalesInvoice invoice = SalesInvoice.builder()
                .organization(org)
                .invoiceNumber(finalInvoiceNumber)
                .invoiceDate(request.invoiceDate())
                .paymentDueDate(request.paymentDueDate())
                .dispatchOrder(dispatch)
                .salesOrder(salesOrder)
                .customer(customer)
                .billingAddress(salesOrder.getBillingAddress())
                .shippingAddress(
                        dispatch.getShippingAddress() != null && !dispatch.getShippingAddress().isBlank()
                                ? dispatch.getShippingAddress()
                                : salesOrder.getShippingAddress())
                .taxAmount(taxAmount)
                .notes(request.notes() != null ? request.notes().trim() : null)
                .status(targetStatus)
                .receivedAmount(BigDecimal.ZERO)
                .creditedAmount(BigDecimal.ZERO)
                .build();

        buildItemsFromDispatch(invoice, dispatch, request.items());

        if (targetStatus == SalesInvoiceStatus.POSTED) {
            invoice.setOutstandingAmount(invoice.getTotalAmount()
                    .subtract(invoice.getReceivedAmount())
                    .subtract(invoice.getCreditedAmount()));
        }

        SalesInvoice saved = salesInvoiceRepository.save(invoice);
        if (saved.getStatus() == SalesInvoiceStatus.POSTED) {
            accountingPostingService.postSalesInvoice(saved);
        }
        log.info("Created sales invoice {} with status {} for org {}",
                saved.getInvoiceNumber(), saved.getStatus(), orgId);

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SalesInvoice createMilestoneInvoice(ProjectBillingMilestone milestone) {
        EngineeringProject project = milestone.getProject();
        Customer customer = project.getCustomer();
        Long orgId = project.getOrganization().getId();
        var context = taxCalculationService.resolveContext(orgId, customer.getTaxId());
        BigDecimal rate = taxCalculationService.resolveEffectiveGstPercent(milestone.getGstPercent(), null, context);
        var tax = taxCalculationService.computeLine(milestone.getSacCode(), BigDecimal.ONE,
                milestone.getBillingAmount(), null, null, rate, context.gstMode());
        SalesInvoice invoice = SalesInvoice.builder()
                .organization(project.getOrganization()).customer(customer)
                .invoiceNumber(getNextInvoiceNumber(orgId)).invoiceDate(LocalDate.now())
                .paymentDueDate(milestone.getDueDate()).billingAddress(customer.getBillingAddress())
                .projectId(project.getId())
                .wbsTaskId(milestone.getWbsTask() == null ? null : milestone.getWbsTask().getId())
                .subtotal(tax.taxableAmount()).taxAmount(tax.taxAmount()).totalAmount(tax.lineTotal())
                .build();
        SalesInvoiceItem line = SalesInvoiceItem.builder()
                .description(milestone.getTitle()).unitOfMeasure("Service").quantity(BigDecimal.ONE)
                .unitPrice(milestone.getBillingAmount()).lineAmount(tax.taxableAmount()).build();
        TaxCalculationService.applyToLine(line, tax);
        invoice.addItem(line);
        invoice.setGstTotals(taxCalculationService.aggregateHeaderTotals(invoice.getItems(), context.gstMode()));
        SalesInvoice saved = salesInvoiceRepository.save(invoice);
        auditLogService.record(orgId, "FINANCE", "SALES_INVOICE", saved.getId(), saved.getInvoiceNumber(),
                "CREATE", "Created milestone invoice " + saved.getInvoiceNumber(), null,
                Map.of("projectId", project.getId(), "milestoneId", milestone.getId()));
        return saved;
    }

    @Override
    @Transactional
    public SalesInvoiceResponse updateSalesInvoice(Long orgId, Long id, UpdateSalesInvoiceRequest request) {
        requireOrg(orgId);

        SalesInvoice invoice = salesInvoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales invoice not found with id: " + id));

        if (invoice.getStatus() == SalesInvoiceStatus.POSTED) {
            throw new IllegalStateException("Cannot edit a posted sales invoice");
        }
        if (invoice.getDispatchOrder() == null) {
            throw new IllegalStateException("Milestone invoice lines are managed by the project billing schedule");
        }

        BigDecimal taxAmount = request.taxAmount() != null ? request.taxAmount() : BigDecimal.ZERO;
        if (taxAmount.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Tax amount cannot be negative");
        }

        SalesInvoiceStatus targetStatus = request.status() != null ? request.status() : invoice.getStatus();
        if (targetStatus == SalesInvoiceStatus.POSTED) {
            DispatchOrder lockedDispatch = dispatchOrderRepository.findByIdAndOrganizationIdForUpdate(
                            invoice.getDispatchOrder().getId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Dispatch order not found"));
            if (salesInvoiceRepository.existsByOrganizationIdAndDispatchOrderIdAndStatusAndIdNot(
                    orgId, lockedDispatch.getId(), SalesInvoiceStatus.POSTED, id)) {
                throw new IllegalStateException(
                        "A posted sales invoice already exists for dispatch " + lockedDispatch.getDispatchNumber());
            }
        }

        invoice.setInvoiceDate(request.invoiceDate());
        invoice.setPaymentDueDate(request.paymentDueDate());
        invoice.setTaxAmount(taxAmount);
        invoice.setNotes(request.notes() != null ? request.notes().trim() : null);
        invoice.setStatus(targetStatus);

        // Rebuild line items from the linked dispatch (prices/qty remain source-of-truth)
        DispatchOrder dispatch = dispatchOrderRepository
                .findByIdAndOrganizationIdWithItems(invoice.getDispatchOrder().getId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Dispatch not found with id: " + invoice.getDispatchOrder().getId()));
        invoice.clearItems();
        buildItemsFromDispatch(invoice, dispatch, request.items());

        if (targetStatus == SalesInvoiceStatus.POSTED) {
            BigDecimal credited = invoice.getCreditedAmount() != null ? invoice.getCreditedAmount() : BigDecimal.ZERO;
            invoice.setOutstandingAmount(invoice.getTotalAmount()
                    .subtract(invoice.getReceivedAmount())
                    .subtract(credited));
        }

        SalesInvoice saved = salesInvoiceRepository.save(invoice);
        if (saved.getStatus() == SalesInvoiceStatus.POSTED) {
            accountingPostingService.postSalesInvoice(saved);
        }
        log.info("Updated sales invoice {} for org {}", saved.getInvoiceNumber(), orgId);

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SalesInvoiceResponse postSalesInvoice(Long orgId, Long id) {
        requireOrg(orgId);

        SalesInvoice invoice = salesInvoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales invoice not found with id: " + id));

        if (invoice.getStatus() == SalesInvoiceStatus.POSTED) {
            throw new IllegalStateException(
                    "Sales invoice " + invoice.getInvoiceNumber() + " is already posted");
        }

        if (invoice.getDispatchOrder() != null) {
            DispatchOrder dispatch = dispatchOrderRepository.findByIdAndOrganizationIdForUpdate(
                            invoice.getDispatchOrder().getId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Dispatch order not found"));

            if (salesInvoiceRepository.existsByOrganizationIdAndDispatchOrderIdAndStatusAndIdNot(
                    orgId, dispatch.getId(), SalesInvoiceStatus.POSTED, id)) {
                throw new IllegalStateException(
                        "A posted sales invoice already exists for dispatch " + dispatch.getDispatchNumber());
            }
        }

        invoice.setStatus(SalesInvoiceStatus.POSTED);
        BigDecimal credited = invoice.getCreditedAmount() != null ? invoice.getCreditedAmount() : BigDecimal.ZERO;
        invoice.setOutstandingAmount(invoice.getTotalAmount()
                .subtract(invoice.getReceivedAmount())
                .subtract(credited));

        SalesInvoice saved = salesInvoiceRepository.save(invoice);
        accountingPostingService.postSalesInvoice(saved);
        auditLogService.record(orgId, "FINANCE", "SALES_INVOICE", saved.getId(), saved.getInvoiceNumber(),
                "POST", "Posted sales invoice " + saved.getInvoiceNumber() + " total " + saved.getTotalAmount(),
                Map.of("status", "DRAFT"),
                Map.of("status", "POSTED", "totalAmount", saved.getTotalAmount(), "taxAmount", saved.getTaxAmount()));
        log.info("Posted sales invoice {} establishing receivable of {} for customer {}",
                saved.getInvoiceNumber(), saved.getOutstandingAmount(), saved.getCustomer().getName());

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public void deleteSalesInvoice(Long orgId, Long id) {
        requireOrg(orgId);

        SalesInvoice invoice = salesInvoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales invoice not found with id: " + id));

        if (invoice.getStatus() == SalesInvoiceStatus.POSTED) {
            throw new IllegalStateException("Cannot delete a posted sales invoice");
        }
        if (invoice.getDispatchOrder() == null) {
            throw new IllegalStateException("Cannot delete an invoice linked to a completed billing milestone");
        }

        auditLogService.record(orgId, "FINANCE", "SALES_INVOICE", invoice.getId(), invoice.getInvoiceNumber(),
                "DELETE", "Deleted draft sales invoice " + invoice.getInvoiceNumber(),
                Map.of("status", invoice.getStatus().name()), null);
        salesInvoiceRepository.delete(invoice);
        log.info("Deleted draft sales invoice {} for org {}", invoice.getInvoiceNumber(), orgId);
    }

    private void buildItemsFromDispatch(
            SalesInvoice invoice,
            DispatchOrder dispatch,
            List<SalesInvoiceItemRequest> lineOverrides) {
        TaxCalculationService.OrgTaxContext taxCtx = taxCalculationService.resolveContext(
                invoice.getOrganization().getId(),
                invoice.getCustomer() != null ? invoice.getCustomer().getTaxId() : null);

        Map<Long, SalesInvoiceItemRequest> overrides = new LinkedHashMap<>();
        if (lineOverrides != null) {
            for (SalesInvoiceItemRequest req : lineOverrides) {
                if (req != null && req.dispatchOrderItemId() != null) {
                    overrides.put(req.dispatchOrderItemId(), req);
                }
            }
        }

        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal computedTaxTotal = BigDecimal.ZERO;
        int lineCount = 0;

        for (DispatchOrderItem dispatchItem : dispatch.getItems()) {
            if (dispatchItem.getDispatchQuantity() == null
                    || dispatchItem.getDispatchQuantity().compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }

            SalesOrderItem soItem = dispatchItem.getSalesOrderItem();
            SalesInvoiceItemRequest overrideReq = overrides.get(dispatchItem.getId());

            BigDecimal unitPrice = soItem != null && soItem.getUnitPrice() != null
                    ? soItem.getUnitPrice()
                    : BigDecimal.ZERO;
            unitPrice = unitPrice.setScale(2, RoundingMode.HALF_UP);
            BigDecimal quantity = dispatchItem.getDispatchQuantity();

            String requestedHsn = overrideReq != null && overrideReq.hsnCode() != null
                    ? overrideReq.hsnCode()
                    : (soItem != null ? soItem.getHsnCode() : null);
            String hsn = taxCalculationService.resolveHsnCode(requestedHsn, dispatchItem.getItem());

            BigDecimal requestedGst = overrideReq != null && overrideReq.gstPercent() != null
                    ? overrideReq.gstPercent()
                    : (soItem != null && soItem.getGstPercent() != null && soItem.getGstPercent().compareTo(BigDecimal.ZERO) > 0
                            ? soItem.getGstPercent()
                            : null);
            BigDecimal gstPct = taxCalculationService.resolveEffectiveGstPercent(requestedGst, dispatchItem.getItem(), taxCtx);

            BigDecimal discPct = null;
            BigDecimal discAmt = null;
            if (overrideReq != null && (overrideReq.discountPercent() != null || overrideReq.discountAmount() != null)) {
                discPct = overrideReq.discountPercent();
                discAmt = overrideReq.discountAmount();
            } else if (soItem != null) {
                if (soItem.getDiscountPercent() != null && soItem.getDiscountPercent().compareTo(BigDecimal.ZERO) > 0) {
                    discPct = soItem.getDiscountPercent();
                } else if (soItem.getDiscountAmount() != null && soItem.getDiscountAmount().compareTo(BigDecimal.ZERO) > 0
                        && soItem.getOrderedQuantity() != null && soItem.getOrderedQuantity().compareTo(BigDecimal.ZERO) > 0) {
                    discAmt = soItem.getDiscountAmount()
                            .multiply(quantity)
                            .divide(soItem.getOrderedQuantity(), 2, RoundingMode.HALF_UP);
                }
            }

            TaxCalculationService.LineCalculation calc = taxCalculationService.computeLine(
                    hsn, quantity, unitPrice, discPct, discAmt, gstPct, taxCtx.gstMode());

            SalesInvoiceItem invItem = SalesInvoiceItem.builder()
                    .dispatchOrderItem(dispatchItem)
                    .item(dispatchItem.getItem())
                    .unitOfMeasure(dispatchItem.getUnitOfMeasure())
                    .quantity(quantity)
                    .unitPrice(unitPrice)
                    .lineAmount(calc.taxableAmount())
                    .build();
            TaxCalculationService.applyToLine(invItem, calc);

            invoice.addItem(invItem);
            subtotal = subtotal.add(calc.taxableAmount());
            computedTaxTotal = computedTaxTotal.add(calc.taxAmount());
            lineCount++;
        }

        if (lineCount == 0) {
            throw new IllegalArgumentException(
                    "Dispatch " + dispatch.getDispatchNumber()
                            + " has no dispatched quantities to invoice");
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
                            .map(SalesInvoiceItem::getDiscountAmount)
                            .reduce(BigDecimal.ZERO, BigDecimal::add));
            invoice.setGstTotals(headerTotals);
        }

        BigDecimal totalAmount = invoice.getSubtotal().add(invoice.getTaxAmount()).setScale(2, RoundingMode.HALF_UP);
        invoice.setTotalAmount(totalAmount);
        BigDecimal creditedOnBuild = invoice.getCreditedAmount() != null ? invoice.getCreditedAmount() : BigDecimal.ZERO;
        invoice.setOutstandingAmount(totalAmount.subtract(invoice.getReceivedAmount()).subtract(creditedOnBuild));
    }

    private EligibleDispatchResponse mapToEligibleDispatchResponse(DispatchOrder dispatch) {
        SalesOrder salesOrder = dispatch.getSalesOrder();
        TaxCalculationService.OrgTaxContext taxCtx = taxCalculationService.resolveContext(
                dispatch.getOrganization().getId(),
                dispatch.getCustomer() != null ? dispatch.getCustomer().getTaxId() : null);

        List<EligibleDispatchItemResponse> items = dispatch.getItems().stream()
                .filter(item -> item.getDispatchQuantity() != null
                        && item.getDispatchQuantity().compareTo(BigDecimal.ZERO) > 0)
                .map(item -> {
                    SalesOrderItem soItem = item.getSalesOrderItem();
                    BigDecimal unitPrice = soItem != null && soItem.getUnitPrice() != null
                            ? soItem.getUnitPrice()
                            : BigDecimal.ZERO;
                    String hsn = taxCalculationService.resolveHsnCode(
                            soItem != null ? soItem.getHsnCode() : null, item.getItem());
                    BigDecimal gstPct = taxCalculationService.resolveEffectiveGstPercent(
                            soItem != null && soItem.getGstPercent() != null && soItem.getGstPercent().compareTo(BigDecimal.ZERO) > 0
                                    ? soItem.getGstPercent() : null,
                            item.getItem(), taxCtx);
                    BigDecimal discPct = soItem != null && soItem.getDiscountPercent() != null
                            ? soItem.getDiscountPercent()
                            : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
                    TaxCalculationService.LineCalculation calc = taxCalculationService.computeLine(
                            hsn, item.getDispatchQuantity(), unitPrice, discPct, null, gstPct, taxCtx.gstMode());

                    return new EligibleDispatchItemResponse(
                            item.getId(),
                            soItem != null ? soItem.getId() : null,
                            item.getItem().getId(),
                            item.getItem().getItemCode(),
                            item.getItem().getName(),
                            item.getUnitOfMeasure(),
                            hsn,
                            item.getDispatchQuantity(),
                            unitPrice.setScale(2, RoundingMode.HALF_UP),
                            calc.discountPercent(),
                            calc.gstPercent(),
                            calc.taxableAmount()
                    );
                })
                .toList();

        return new EligibleDispatchResponse(
                dispatch.getId(),
                dispatch.getDispatchNumber(),
                salesOrder.getId(),
                salesOrder.getOrderNumber(),
                dispatch.getCustomer().getId(),
                dispatch.getCustomer().getCustomerCode(),
                dispatch.getCustomer().getName(),
                dispatch.getCustomer().getTaxId(),
                salesOrder.getBillingAddress(),
                dispatch.getShippingAddress() != null && !dispatch.getShippingAddress().isBlank()
                        ? dispatch.getShippingAddress()
                        : salesOrder.getShippingAddress(),
                dispatch.getDispatchWarehouse().getId(),
                dispatch.getDispatchWarehouse().getWarehouseCode(),
                dispatch.getDispatchWarehouse().getName(),
                dispatch.getDispatchDate(),
                items
        );
    }

    private SalesInvoiceResponse mapToResponse(SalesInvoice invoice) {
        List<SalesInvoiceItemResponse> items = invoice.getItems().stream()
                .map(item -> new SalesInvoiceItemResponse(
                        item.getId(),
                        item.getDispatchOrderItem() != null ? item.getDispatchOrderItem().getId() : null,
                        item.getItem() != null ? item.getItem().getId() : null,
                        item.getItem() != null ? item.getItem().getItemCode() : "MILESTONE",
                        item.getItem() != null ? item.getItem().getName()
                                : (item.getDescription() != null ? item.getDescription() : "Milestone billing"),
                        item.getUnitOfMeasure(),
                        item.getHsnCode() != null ? item.getHsnCode()
                                : (item.getItem() != null ? item.getItem().getHsnCode() : null),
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

        List<CustomerReceiptHistoryItemResponse> receiptHistory = customerReceiptRepository
                .findByOrganizationIdAndSalesInvoiceIdAndStatusOrderByReceiptDateAscIdAsc(
                        invoice.getOrganization().getId(),
                        invoice.getId(),
                        CustomerReceiptStatus.POSTED)
                .stream()
                .map(r -> new CustomerReceiptHistoryItemResponse(
                        r.getId(),
                        r.getReceiptNumber(),
                        r.getReceiptDate(),
                        r.getPaymentMethod(),
                        r.getPaymentReference(),
                        r.getAmount()))
                .toList();

        GstHeaderTotals gst = invoice.getGstTotals() != null ? invoice.getGstTotals() : GstHeaderTotals.zero();
        List<HsnTaxSummaryResponse> hsnSummary = taxCalculationService.summarizeByHsn(invoice.getItems());

        return new SalesInvoiceResponse(
                invoice.getId(),
                invoice.getInvoiceNumber(),
                invoice.getInvoiceDate(),
                invoice.getPaymentDueDate(),
                invoice.getDispatchOrder() != null ? invoice.getDispatchOrder().getId() : null,
                invoice.getDispatchOrder() != null ? invoice.getDispatchOrder().getDispatchNumber() : null,
                invoice.getSalesOrder() != null ? invoice.getSalesOrder().getId() : null,
                invoice.getSalesOrder() != null ? invoice.getSalesOrder().getOrderNumber() : null,
                invoice.getCustomer().getId(),
                invoice.getCustomer().getCustomerCode(),
                invoice.getCustomer().getName(),
                invoice.getCustomer().getTaxId(),
                invoice.getBillingAddress(),
                invoice.getShippingAddress(),
                invoice.getSubtotal(),
                gst.getDiscountAmount(),
                invoice.getTaxAmount(),
                gst.getCgstAmount(),
                gst.getSgstAmount(),
                gst.getIgstAmount(),
                gst.getGstMode(),
                hsnSummary,
                invoice.getTotalAmount(),
                invoice.getReceivedAmount(),
                invoice.getCreditedAmount() != null ? invoice.getCreditedAmount() : BigDecimal.ZERO,
                invoice.getOutstandingAmount(),
                derivePaymentStatus(invoice),
                receiptHistory,
                invoice.getNotes(),
                invoice.getStatus(),
                invoice.getIrn(),
                invoice.getAckNumber(),
                invoice.getAckDate(),
                invoice.getSignedQrCode(),
                invoice.getEinvoiceStatus() != null ? invoice.getEinvoiceStatus().name() : "NONE",
                items.size(),
                items,
                invoice.getCreatedAt(),
                invoice.getUpdatedAt()
        );
    }

    private InvoicePaymentStatus derivePaymentStatus(SalesInvoice invoice) {
        BigDecimal received = invoice.getReceivedAmount() != null ? invoice.getReceivedAmount() : BigDecimal.ZERO;
        BigDecimal outstanding = invoice.getOutstandingAmount() != null
                ? invoice.getOutstandingAmount()
                : invoice.getTotalAmount();
        if (received.compareTo(BigDecimal.ZERO) <= 0) {
            return InvoicePaymentStatus.UNPAID;
        }
        if (outstanding.compareTo(BigDecimal.ZERO) <= 0) {
            return InvoicePaymentStatus.PAID;
        }
        return InvoicePaymentStatus.PARTIALLY_PAID;
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] generateInvoicePdf(Long orgId, Long id) {
        requireOrg(orgId);
        SalesInvoice invoice = salesInvoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales invoice not found with id: " + id));

        Organization org = invoice.getOrganization();
        Customer c = invoice.getCustomer();
        SalesOrder so = invoice.getSalesOrder();
        String currencyStr = LinearPdfBuilder.normalizeCurrencyCode(
                (so != null && so.getCurrency() != null && !so.getCurrency().isBlank())
                        ? so.getCurrency()
                        : org.getBaseCurrency()
        );
        InvoicePaymentStatus paymentStatus = derivePaymentStatus(invoice);
        String badgeStatus = invoice.getStatus() == SalesInvoiceStatus.POSTED
                ? paymentStatus.name()
                : invoice.getStatus().name();
        String billAddress = invoice.getBillingAddress() != null && !invoice.getBillingAddress().isBlank()
                ? invoice.getBillingAddress() : c.getBillingAddress();
        String shipAddress = invoice.getShippingAddress() != null && !invoice.getShippingAddress().isBlank()
                ? invoice.getShippingAddress() : c.getShippingAddress();

        GstHeaderTotals gst = invoice.getGstTotals() != null ? invoice.getGstTotals() : GstHeaderTotals.zero();
        List<HsnTaxSummaryResponse> hsnSummary = taxCalculationService.summarizeByHsn(invoice.getItems());

        LinearPdfBuilder builder = LinearPdfBuilder.create("Sales Invoice", invoice.getInvoiceNumber(), org.getName())
                .subtitle("Accounts Receivable & Tax Invoice")
                .orgMeta(org.getCountry())
                .status(badgeStatus)
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Invoice Date", LinearPdfBuilder.formatDate(invoice.getInvoiceDate())),
                        LinearPdfBuilder.MetaField.mono("Payment Due", LinearPdfBuilder.formatDate(invoice.getPaymentDueDate())),
                        LinearPdfBuilder.MetaField.mono("Sales Order", so != null ? so.getOrderNumber() : "ETO Milestone"),
                        LinearPdfBuilder.MetaField.mono("Dispatch Ref",
                                invoice.getDispatchOrder() != null ? invoice.getDispatchOrder().getDispatchNumber() : "Progress Bill")
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of(
                                "Billed to",
                                c.getName() + " (" + c.getCustomerCode() + ")",
                                c.getTaxId() != null && !c.getTaxId().isBlank() ? "Tax ID: " + c.getTaxId() : null,
                                c.getContactPerson() != null && !c.getContactPerson().isBlank() ? "Attn: " + c.getContactPerson() : null,
                                c.getEmail(),
                                c.getPhone(),
                                billAddress
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Ship to",
                                shipAddress != null && !shipAddress.isBlank() ? shipAddress : "Same as billing address",
                                so != null && so.getCustomerPoReference() != null && !so.getCustomerPoReference().isBlank()
                                        ? "Customer PO: " + so.getCustomerPoReference() : null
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
                            for (SalesInvoiceItem item : invoice.getItems()) {
                                String hsn = item.getHsnCode() != null && !item.getHsnCode().isBlank()
                                        ? item.getHsnCode()
                                        : (item.getItem() != null && item.getItem().getHsnCode() != null ? item.getItem().getHsnCode() : "—");
                                BigDecimal disc = item.getDiscountAmount() != null ? item.getDiscountAmount() : BigDecimal.ZERO;
                                BigDecimal gstPct = item.getGstPercent() != null ? item.getGstPercent() : BigDecimal.ZERO;
                                BigDecimal lineTotal = item.getLineTotal() != null && item.getLineTotal().signum() > 0
                                        ? item.getLineTotal()
                                        : item.getLineAmount();
                                String lineName = item.getItem() != null
                                        ? item.getItem().getName()
                                        : (item.getDescription() != null ? item.getDescription() : "Milestone billing");
                                String lineSub = item.getItem() != null
                                        ? item.getItem().getItemCode() + " · " + item.getUnitOfMeasure()
                                        : "ETO Milestone · " + item.getUnitOfMeasure();
                                writer.addRow(
                                        LinearPdfBuilder.muted(String.valueOf(idx++)),
                                        LinearPdfBuilder.item(lineName, lineSub),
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
        totalLines.add(LinearPdfBuilder.TotalLine.row("Amount Received", LinearPdfBuilder.formatMoney(invoice.getReceivedAmount(), currencyStr)));
        totalLines.add(LinearPdfBuilder.TotalLine.grandTotal("Balance Due (" + currencyStr + ")", LinearPdfBuilder.formatMoney(invoice.getOutstandingAmount(), currencyStr)));

        if (invoice.getSignedQrCode() != null && !invoice.getSignedQrCode().isBlank()) {
            boolean sandbox = invoice.getSignedQrCode().startsWith(com.mandren.service.gst.SandboxGstGspClient.SANDBOX_QR_PREFIX);
            builder.qrCodeBlock(
                    sandbox ? "SANDBOX e-Invoice (not valid for tax)" : "NIC e-Invoice Verification",
                    List.of(
                            "IRN: " + (invoice.getIrn() != null ? invoice.getIrn() : "—"),
                            "Ack No: " + (invoice.getAckNumber() != null ? invoice.getAckNumber() : "—"),
                            "Ack Date: " + (invoice.getAckDate() != null ? invoice.getAckDate().toString() : "—"),
                            "Status: " + (invoice.getEinvoiceStatus() != null ? invoice.getEinvoiceStatus().name() : "NONE")
                    ),
                    invoice.getSignedQrCode()
            );
        }

        return builder
                .notesAndTotals("Invoice Notes", invoice.getNotes(), totalLines.toArray(new LinearPdfBuilder.TotalLine[0]))
                .build();
    }

    private void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }
}
