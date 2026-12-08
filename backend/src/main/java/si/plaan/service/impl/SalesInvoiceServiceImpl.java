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
import si.plaan.dto.request.CreateSalesInvoiceRequest;
import si.plaan.dto.request.UpdateSalesInvoiceRequest;
import si.plaan.dto.response.*;
import si.plaan.entity.*;
import si.plaan.exception.ResourceNotFoundException;
import si.plaan.repository.CustomerReceiptRepository;
import si.plaan.repository.DispatchOrderRepository;
import si.plaan.repository.OrganizationRepository;
import si.plaan.repository.SalesInvoiceRepository;
import si.plaan.service.SalesInvoiceService;
import si.plaan.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SalesInvoiceServiceImpl implements SalesInvoiceService {

    private final SalesInvoiceRepository salesInvoiceRepository;
    private final DispatchOrderRepository dispatchOrderRepository;
    private final OrganizationRepository organizationRepository;
    private final CustomerReceiptRepository customerReceiptRepository;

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
                Predicate dispatchLike = cb.like(cb.lower(root.get("dispatchOrder").get("dispatchNumber")), pattern);
                Predicate soLike = cb.like(cb.lower(root.get("salesOrder").get("orderNumber")), pattern);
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

        buildItemsFromDispatch(invoice, dispatch);

        if (targetStatus == SalesInvoiceStatus.POSTED) {
            invoice.setOutstandingAmount(invoice.getTotalAmount()
                    .subtract(invoice.getReceivedAmount())
                    .subtract(invoice.getCreditedAmount()));
        }

        SalesInvoice saved = salesInvoiceRepository.save(invoice);
        log.info("Created sales invoice {} with status {} for org {}",
                saved.getInvoiceNumber(), saved.getStatus(), orgId);

        return mapToResponse(saved);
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
        buildItemsFromDispatch(invoice, dispatch);

        if (targetStatus == SalesInvoiceStatus.POSTED) {
            BigDecimal credited = invoice.getCreditedAmount() != null ? invoice.getCreditedAmount() : BigDecimal.ZERO;
            invoice.setOutstandingAmount(invoice.getTotalAmount()
                    .subtract(invoice.getReceivedAmount())
                    .subtract(credited));
        }

        SalesInvoice saved = salesInvoiceRepository.save(invoice);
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

        // Serialize posts against the same dispatch
        DispatchOrder dispatch = dispatchOrderRepository.findByIdAndOrganizationIdForUpdate(
                        invoice.getDispatchOrder().getId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Dispatch order not found"));

        if (salesInvoiceRepository.existsByOrganizationIdAndDispatchOrderIdAndStatusAndIdNot(
                orgId, dispatch.getId(), SalesInvoiceStatus.POSTED, id)) {
            throw new IllegalStateException(
                    "A posted sales invoice already exists for dispatch " + dispatch.getDispatchNumber());
        }

        invoice.setStatus(SalesInvoiceStatus.POSTED);
        BigDecimal credited = invoice.getCreditedAmount() != null ? invoice.getCreditedAmount() : BigDecimal.ZERO;
        invoice.setOutstandingAmount(invoice.getTotalAmount()
                .subtract(invoice.getReceivedAmount())
                .subtract(credited));

        SalesInvoice saved = salesInvoiceRepository.save(invoice);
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

        salesInvoiceRepository.delete(invoice);
        log.info("Deleted draft sales invoice {} for org {}", invoice.getInvoiceNumber(), orgId);
    }

    private void buildItemsFromDispatch(SalesInvoice invoice, DispatchOrder dispatch) {
        BigDecimal subtotal = BigDecimal.ZERO;
        int lineCount = 0;

        for (DispatchOrderItem dispatchItem : dispatch.getItems()) {
            if (dispatchItem.getDispatchQuantity() == null
                    || dispatchItem.getDispatchQuantity().compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }

            BigDecimal unitPrice = dispatchItem.getSalesOrderItem() != null
                    ? dispatchItem.getSalesOrderItem().getUnitPrice()
                    : BigDecimal.ZERO;
            if (unitPrice == null) {
                unitPrice = BigDecimal.ZERO;
            }
            unitPrice = unitPrice.setScale(2, RoundingMode.HALF_UP);

            BigDecimal quantity = dispatchItem.getDispatchQuantity();
            BigDecimal lineAmount = quantity.multiply(unitPrice).setScale(2, RoundingMode.HALF_UP);

            SalesInvoiceItem invItem = SalesInvoiceItem.builder()
                    .dispatchOrderItem(dispatchItem)
                    .item(dispatchItem.getItem())
                    .unitOfMeasure(dispatchItem.getUnitOfMeasure())
                    .quantity(quantity)
                    .unitPrice(unitPrice)
                    .lineAmount(lineAmount)
                    .build();

            invoice.addItem(invItem);
            subtotal = subtotal.add(lineAmount);
            lineCount++;
        }

        if (lineCount == 0) {
            throw new IllegalArgumentException(
                    "Dispatch " + dispatch.getDispatchNumber()
                            + " has no dispatched quantities to invoice");
        }

        invoice.setSubtotal(subtotal);
        BigDecimal totalAmount = subtotal.add(invoice.getTaxAmount()).setScale(2, RoundingMode.HALF_UP);
        invoice.setTotalAmount(totalAmount);
        BigDecimal creditedOnBuild = invoice.getCreditedAmount() != null ? invoice.getCreditedAmount() : BigDecimal.ZERO;
        invoice.setOutstandingAmount(totalAmount.subtract(invoice.getReceivedAmount()).subtract(creditedOnBuild));
    }

    private EligibleDispatchResponse mapToEligibleDispatchResponse(DispatchOrder dispatch) {
        SalesOrder salesOrder = dispatch.getSalesOrder();

        List<EligibleDispatchItemResponse> items = dispatch.getItems().stream()
                .filter(item -> item.getDispatchQuantity() != null
                        && item.getDispatchQuantity().compareTo(BigDecimal.ZERO) > 0)
                .map(item -> {
                    BigDecimal unitPrice = item.getSalesOrderItem() != null
                            ? item.getSalesOrderItem().getUnitPrice()
                            : BigDecimal.ZERO;
                    if (unitPrice == null) {
                        unitPrice = BigDecimal.ZERO;
                    }
                    BigDecimal lineAmount = item.getDispatchQuantity()
                            .multiply(unitPrice)
                            .setScale(2, RoundingMode.HALF_UP);

                    return new EligibleDispatchItemResponse(
                            item.getId(),
                            item.getSalesOrderItem() != null ? item.getSalesOrderItem().getId() : null,
                            item.getItem().getId(),
                            item.getItem().getItemCode(),
                            item.getItem().getName(),
                            item.getUnitOfMeasure(),
                            item.getDispatchQuantity(),
                            unitPrice.setScale(2, RoundingMode.HALF_UP),
                            lineAmount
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
                        item.getDispatchOrderItem().getId(),
                        item.getItem().getId(),
                        item.getItem().getItemCode(),
                        item.getItem().getName(),
                        item.getUnitOfMeasure(),
                        item.getItem().getHsnCode(),
                        item.getQuantity(),
                        item.getUnitPrice(),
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

        return new SalesInvoiceResponse(
                invoice.getId(),
                invoice.getInvoiceNumber(),
                invoice.getInvoiceDate(),
                invoice.getPaymentDueDate(),
                invoice.getDispatchOrder().getId(),
                invoice.getDispatchOrder().getDispatchNumber(),
                invoice.getSalesOrder().getId(),
                invoice.getSalesOrder().getOrderNumber(),
                invoice.getCustomer().getId(),
                invoice.getCustomer().getCustomerCode(),
                invoice.getCustomer().getName(),
                invoice.getCustomer().getTaxId(),
                invoice.getBillingAddress(),
                invoice.getShippingAddress(),
                invoice.getSubtotal(),
                invoice.getTaxAmount(),
                invoice.getTotalAmount(),
                invoice.getReceivedAmount(),
                invoice.getCreditedAmount() != null ? invoice.getCreditedAmount() : BigDecimal.ZERO,
                invoice.getOutstandingAmount(),
                derivePaymentStatus(invoice),
                receiptHistory,
                invoice.getNotes(),
                invoice.getStatus(),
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
        String currencyStr = so.getCurrency() != null && !so.getCurrency().isBlank()
                ? so.getCurrency()
                : (org.getBaseCurrency() != null ? org.getBaseCurrency() : "INR");
        InvoicePaymentStatus paymentStatus = derivePaymentStatus(invoice);
        String badgeStatus = invoice.getStatus() == SalesInvoiceStatus.POSTED
                ? paymentStatus.name()
                : invoice.getStatus().name();
        String billAddress = invoice.getBillingAddress() != null && !invoice.getBillingAddress().isBlank()
                ? invoice.getBillingAddress() : c.getBillingAddress();
        String shipAddress = invoice.getShippingAddress() != null && !invoice.getShippingAddress().isBlank()
                ? invoice.getShippingAddress() : c.getShippingAddress();

        return LinearPdfBuilder.create("Sales Invoice", invoice.getInvoiceNumber(), org.getName())
                .subtitle("Accounts Receivable & Tax Invoice")
                .orgMeta(org.getCountry())
                .status(badgeStatus)
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Invoice Date", LinearPdfBuilder.formatDate(invoice.getInvoiceDate())),
                        LinearPdfBuilder.MetaField.mono("Payment Due", LinearPdfBuilder.formatDate(invoice.getPaymentDueDate())),
                        LinearPdfBuilder.MetaField.mono("Sales Order", so.getOrderNumber()),
                        LinearPdfBuilder.MetaField.mono("Dispatch Ref", invoice.getDispatchOrder().getDispatchNumber())
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of(
                                "Bill To",
                                c.getName() + " (" + c.getCustomerCode() + ")",
                                c.getTaxId() != null && !c.getTaxId().isBlank() ? "Tax ID: " + c.getTaxId() : null,
                                c.getContactPerson() != null && !c.getContactPerson().isBlank() ? "Attn: " + c.getContactPerson() : null,
                                c.getEmail(),
                                c.getPhone(),
                                billAddress
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Ship To & Terms",
                                shipAddress != null && !shipAddress.isBlank() ? shipAddress : "Same as billing address",
                                so.getCustomerPoReference() != null && !so.getCustomerPoReference().isBlank()
                                        ? "Customer PO: " + so.getCustomerPoReference() : null,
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
                            for (SalesInvoiceItem item : invoice.getItems()) {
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
                        "Invoice Notes",
                        invoice.getNotes(),
                        LinearPdfBuilder.TotalLine.row("Subtotal", LinearPdfBuilder.formatMoney(invoice.getSubtotal(), currencyStr)),
                        LinearPdfBuilder.TotalLine.row("Tax Amount", LinearPdfBuilder.formatMoney(invoice.getTaxAmount(), currencyStr)),
                        LinearPdfBuilder.TotalLine.bold("Invoice Total", LinearPdfBuilder.formatMoney(invoice.getTotalAmount(), currencyStr)),
                        LinearPdfBuilder.TotalLine.row("Amount Received", LinearPdfBuilder.formatMoney(invoice.getReceivedAmount(), currencyStr)),
                        LinearPdfBuilder.TotalLine.grandTotal("Balance Due (" + currencyStr + ")", LinearPdfBuilder.formatMoney(invoice.getOutstandingAmount(), currencyStr))
                )
                .signatures("Prepared By", "Authorized Signatory")
                .build();
    }

    private void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }
}
