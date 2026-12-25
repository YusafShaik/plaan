package com.mandren.service.impl;

import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.QuotationService;
import com.mandren.service.SalesOrderService;
import com.mandren.service.TaxCalculationService;
import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class QuotationServiceImpl implements QuotationService {

    private static final String QT_PREFIX = "QT-";

    private final QuotationRepository quotationRepository;
    private final OrganizationRepository organizationRepository;
    private final CustomerRepository customerRepository;
    private final WarehouseRepository warehouseRepository;
    private final ItemRepository itemRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final SalesOrderService salesOrderService;
    private final TaxCalculationService taxCalculationService;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<QuotationResponse> getQuotations(
            Long orgId, String search, QuotationStatus status, Long customerId, Pageable pageable) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Specification<Quotation> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (customerId != null) {
                predicates.add(cb.equal(root.get("customer").get("id"), customerId));
            }
            if (search != null && !search.trim().isEmpty()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                Join<Quotation, Customer> customerJoin = root.join("customer");
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("quoteNumber")), pattern),
                        cb.like(cb.lower(customerJoin.get("name")), pattern),
                        cb.like(cb.lower(customerJoin.get("customerCode")), pattern)
                ));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<Quotation> page = quotationRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::mapToResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public QuotationSummaryResponse getSummary(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        return new QuotationSummaryResponse(
                quotationRepository.countByOrganizationId(orgId),
                quotationRepository.countByOrganizationIdAndStatus(orgId, QuotationStatus.DRAFT),
                quotationRepository.countByOrganizationIdAndStatus(orgId, QuotationStatus.SENT),
                quotationRepository.countByOrganizationIdAndStatus(orgId, QuotationStatus.ACCEPTED),
                quotationRepository.countByOrganizationIdAndStatus(orgId, QuotationStatus.CONVERTED),
                quotationRepository.sumOpenPipelineValueByOrganizationId(orgId)
        );
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextQuoteNumber(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        int maxNum = quotationRepository.findMaxQuoteNumberByOrganizationId(orgId);
        return String.format("%s%03d", QT_PREFIX, maxNum + 1);
    }

    @Override
    @Transactional(readOnly = true)
    public QuotationResponse getQuotationById(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Quotation q = quotationRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found with id: " + id));
        return mapToResponse(q);
    }

    @Override
    @Transactional
    public QuotationResponse createQuotation(Long orgId, CreateQuotationRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        Customer customer = customerRepository.findByIdAndOrganizationId(request.customerId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + request.customerId()));
        if (!customer.isActive()) {
            throw new IllegalArgumentException("Cannot create quotation for inactive customer: " + customer.getName());
        }

        Warehouse warehouse = null;
        if (request.dispatchWarehouseId() != null) {
            warehouse = warehouseRepository.findByIdAndOrganizationId(request.dispatchWarehouseId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + request.dispatchWarehouseId()));
        }

        String quoteNumber = request.quoteNumber() != null ? request.quoteNumber().trim() : "";
        if (quoteNumber.isEmpty() || quoteNumber.equalsIgnoreCase("QT-...") || quoteNumber.equalsIgnoreCase("AUTO")) {
            quoteNumber = getNextQuoteNumber(orgId);
        } else if (quotationRepository.existsByOrganizationIdAndQuoteNumberIgnoreCaseAndRevisionNumber(orgId, quoteNumber, 1)) {
            throw new IllegalArgumentException("Quotation number already exists: " + quoteNumber);
        }

        Quotation quotation = Quotation.builder()
                .organization(org)
                .quoteNumber(quoteNumber)
                .revisionNumber(1)
                .customer(customer)
                .dispatchWarehouse(warehouse)
                .quoteDate(request.quoteDate())
                .validUntil(request.validUntil())
                .customerReference(clean(request.customerReference()))
                .billingAddress(clean(request.billingAddress()) != null ? clean(request.billingAddress()) : customer.getBillingAddress())
                .shippingAddress(clean(request.shippingAddress()) != null ? clean(request.shippingAddress()) : (customer.getShippingAddress() != null ? customer.getShippingAddress() : customer.getBillingAddress()))
                .paymentTerms(clean(request.paymentTerms()))
                .notes(clean(request.notes()))
                .status(request.status() != null && request.status() != QuotationStatus.CONVERTED ? request.status() : QuotationStatus.DRAFT)
                .currency(org.getBaseCurrency() != null ? org.getBaseCurrency() : "INR")
                .build();

        attachItemsAndTotals(quotation, request.items(), orgId);
        Quotation saved = quotationRepository.save(quotation);
        log.info("Created Quotation {} Rev {} for org {}", saved.getQuoteNumber(), saved.getRevisionNumber(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public QuotationResponse updateQuotation(Long orgId, Long id, UpdateQuotationRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Quotation q = quotationRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found with id: " + id));
        if (q.getStatus() != QuotationStatus.DRAFT && q.getStatus() != QuotationStatus.SENT) {
            throw new IllegalStateException("Only Draft or Sent quotations can be edited. Current status: " + q.getStatus());
        }

        Customer customer = customerRepository.findByIdAndOrganizationId(request.customerId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + request.customerId()));
        Warehouse warehouse = request.dispatchWarehouseId() != null
                ? warehouseRepository.findByIdAndOrganizationId(request.dispatchWarehouseId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + request.dispatchWarehouseId()))
                : null;

        q.setCustomer(customer);
        q.setDispatchWarehouse(warehouse);
        q.setQuoteDate(request.quoteDate());
        q.setValidUntil(request.validUntil());
        q.setCustomerReference(clean(request.customerReference()));
        q.setBillingAddress(clean(request.billingAddress()));
        q.setShippingAddress(clean(request.shippingAddress()));
        q.setPaymentTerms(clean(request.paymentTerms()));
        q.setNotes(clean(request.notes()));
        q.getItems().clear();
        attachItemsAndTotals(q, request.items(), orgId);

        Quotation saved = quotationRepository.save(q);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public QuotationResponse updateStatus(Long orgId, Long id, QuotationStatus status) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Quotation q = quotationRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found with id: " + id));
        if (q.getStatus() == QuotationStatus.CONVERTED || q.getStatus() == QuotationStatus.REVISED) {
            throw new IllegalStateException("Cannot manually change status of a " + q.getStatus() + " quotation.");
        }
        if (status == QuotationStatus.CONVERTED || status == QuotationStatus.REVISED) {
            throw new IllegalArgumentException("Use revise or convert endpoints for " + status + " transitions.");
        }
        q.setStatus(status);
        return mapToResponse(quotationRepository.save(q));
    }

    @Override
    @Transactional
    public QuotationResponse createRevision(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Quotation source = quotationRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found with id: " + id));
        if (source.getStatus() == QuotationStatus.CONVERTED) {
            throw new IllegalStateException("Cannot revise a quotation that has already been converted to a Sales Order.");
        }

        int nextRev = quotationRepository.findMaxRevisionForQuoteNumber(orgId, source.getQuoteNumber()) + 1;
        source.setStatus(QuotationStatus.REVISED);
        quotationRepository.save(source);

        Quotation revision = Quotation.builder()
                .organization(source.getOrganization())
                .quoteNumber(source.getQuoteNumber())
                .revisionNumber(nextRev)
                .parentQuotation(source)
                .customer(source.getCustomer())
                .dispatchWarehouse(source.getDispatchWarehouse())
                .quoteDate(LocalDate.now())
                .validUntil(source.getValidUntil())
                .customerReference(source.getCustomerReference())
                .billingAddress(source.getBillingAddress())
                .shippingAddress(source.getShippingAddress())
                .paymentTerms(source.getPaymentTerms())
                .notes(source.getNotes())
                .status(QuotationStatus.DRAFT)
                .currency(source.getCurrency())
                .build();

        List<QuotationItemRequest> clonedLines = source.getItems().stream()
                .map(it -> new QuotationItemRequest(
                        it.getItem().getId(),
                        it.getQuantity(),
                        it.getUnitPrice(),
                        it.getDiscountPercent(),
                        it.getDiscountAmount(),
                        it.getGstPercent(),
                        it.getHsnCode()
                ))
                .toList();
        attachItemsAndTotals(revision, clonedLines, orgId);

        Quotation saved = quotationRepository.save(revision);
        log.info("Cloned Quotation {} Rev {} -> Rev {} for org {}", saved.getQuoteNumber(), source.getRevisionNumber(), nextRev, orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SalesOrderResponse convertToSalesOrder(Long orgId, Long id, Long dispatchWarehouseId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Quotation q = quotationRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found with id: " + id));
        if (q.getStatus() == QuotationStatus.CONVERTED) {
            throw new IllegalStateException("Quotation is already converted to a Sales Order.");
        }
        if (q.getStatus() == QuotationStatus.REVISED || q.getStatus() == QuotationStatus.REJECTED || q.getStatus() == QuotationStatus.EXPIRED) {
            throw new IllegalStateException("Cannot convert a " + q.getStatus() + " quotation to a Sales Order.");
        }

        Long whId = dispatchWarehouseId != null
                ? dispatchWarehouseId
                : (q.getDispatchWarehouse() != null
                        ? q.getDispatchWarehouse().getId()
                        : warehouseRepository.findFirstByOrganizationIdAndActiveTrueOrderByIdAsc(orgId)
                                .map(Warehouse::getId)
                                .orElseThrow(() -> new IllegalStateException("No active warehouse available for dispatch.")));

        List<SalesOrderItemRequest> soItems = q.getItems().stream()
                .map(it -> new SalesOrderItemRequest(
                        null,
                        it.getItem().getId(),
                        it.getQuantity(),
                        it.getUnitPrice(),
                        it.getDiscountPercent(),
                        it.getDiscountAmount(),
                        it.getGstPercent(),
                        it.getHsnCode()
                ))
                .toList();

        SalesOrderResponse soRes = salesOrderService.createSalesOrder(orgId, new CreateSalesOrderRequest(
                null,
                q.getCustomer().getId(),
                whId,
                LocalDate.now(),
                q.getValidUntil(),
                q.getCustomerReference() != null ? q.getCustomerReference() : (q.getQuoteNumber() + " Rev " + q.getRevisionNumber()),
                q.getBillingAddress(),
                q.getShippingAddress(),
                q.getNotes(),
                SalesOrderStatus.CONFIRMED,
                soItems
        ));

        SalesOrder soEntity = salesOrderRepository.findByIdAndOrganizationId(soRes.id(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Converted Sales Order not found"));
        q.setStatus(QuotationStatus.CONVERTED);
        q.setConvertedSalesOrder(soEntity);
        quotationRepository.save(q);

        log.info("Converted Quotation {} Rev {} -> Sales Order {} for org {}", q.getQuoteNumber(), q.getRevisionNumber(), soRes.orderNumber(), orgId);
        return soRes;
    }

    @Override
    @Transactional
    public void deleteDraftQuotation(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Quotation q = quotationRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found with id: " + id));
        if (q.getStatus() != QuotationStatus.DRAFT) {
            throw new IllegalStateException("Only draft quotations can be deleted.");
        }
        quotationRepository.delete(q);
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] generateQuotationPdf(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Quotation q = quotationRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found with id: " + id));
        Organization org = q.getOrganization();
        Customer c = q.getCustomer();
        String currencyStr = LinearPdfBuilder.normalizeCurrencyCode(
                q.getCurrency() != null ? q.getCurrency() : org.getBaseCurrency());

        return LinearPdfBuilder.create("Sales Quotation", q.getQuoteNumber() + " · Rev " + q.getRevisionNumber(), org.getName())
                .subtitle("Commercial Offer & Line-Level Tax Breakdown")
                .orgMeta(org.getCountry())
                .status(q.getStatus().name())
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Quote Date", LinearPdfBuilder.formatDate(q.getQuoteDate())),
                        LinearPdfBuilder.MetaField.mono("Valid Until", LinearPdfBuilder.formatDate(q.getValidUntil())),
                        LinearPdfBuilder.MetaField.mono("Payment Terms", q.getPaymentTerms() != null ? q.getPaymentTerms() : "—"),
                        LinearPdfBuilder.MetaField.mono("Currency", currencyStr)
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of(
                                "Customer",
                                c.getName() + " (" + c.getCustomerCode() + ")",
                                c.getTaxId() != null && !c.getTaxId().isBlank() ? "Tax ID: " + c.getTaxId() : null,
                                c.getEmail(),
                                c.getPhone(),
                                q.getBillingAddress()
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Quotation Details",
                                "Revision: Rev " + q.getRevisionNumber(),
                                q.getCustomerReference() != null ? "Ref: " + q.getCustomerReference() : null,
                                q.getDispatchWarehouse() != null ? "Dispatch Wh: " + q.getDispatchWarehouse().getName() : null,
                                "Line Items: " + q.getItems().size()
                        )
                )
                .heroCallout(
                        LinearPdfBuilder.formatMoney(q.getTotalAmount(), currencyStr)
                                + (q.getValidUntil() != null ? " · valid until " + LinearPdfBuilder.formatDate(q.getValidUntil()) : "")
                )
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 5f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("ITEM", 34f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("HSN", 10f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("QTY", 10f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("RATE", 13f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("GST %", 10f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("TOTAL", 18f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            int idx = 1;
                            for (QuotationItem it : q.getItems()) {
                                writer.addRow(
                                        LinearPdfBuilder.muted(String.valueOf(idx++)),
                                        LinearPdfBuilder.item(it.getItem().getName(), it.getItem().getItemCode() + " · " + it.getUnitOfMeasure()),
                                        LinearPdfBuilder.mono(it.getHsnCode() != null ? it.getHsnCode() : "—"),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatQty(it.getQuantity())),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(it.getUnitPrice(), currencyStr)),
                                        LinearPdfBuilder.num(it.getGstPercent().stripTrailingZeros().toPlainString() + "%"),
                                        LinearPdfBuilder.numBold(LinearPdfBuilder.formatMoney(it.getLineTotal(), currencyStr))
                                );
                            }
                        }
                )
                .notesAndTotals(
                        "Terms & Notes",
                        q.getNotes(),
                        LinearPdfBuilder.TotalLine.row("Subtotal", LinearPdfBuilder.formatMoney(q.getSubtotal(), currencyStr)),
                        LinearPdfBuilder.TotalLine.row("GST / Tax", LinearPdfBuilder.formatMoney(q.getTaxAmount(), currencyStr)),
                        LinearPdfBuilder.TotalLine.grandTotal("Quotation Total (" + currencyStr + ")", LinearPdfBuilder.formatMoney(q.getTotalAmount(), currencyStr))
                )
                .signatures("Authorized Signatory", "Customer Acceptance")
                .build();
    }

    private void attachItemsAndTotals(Quotation quotation, List<QuotationItemRequest> requests, Long orgId) {
        if (requests == null || requests.isEmpty()) {
            throw new IllegalArgumentException("At least one item is required in the quotation");
        }
        TaxCalculationService.OrgTaxContext taxCtx = taxCalculationService.resolveContext(orgId, quotation.getCustomer().getTaxId());
        Set<Long> seen = new HashSet<>();
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal taxTotal = BigDecimal.ZERO;
        BigDecimal grandTotal = BigDecimal.ZERO;

        for (QuotationItemRequest req : requests) {
            if (!seen.add(req.itemId())) {
                throw new IllegalArgumentException("Duplicate item in quotation: " + req.itemId());
            }
            Item item = itemRepository.findByIdAndOrganizationId(req.itemId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + req.itemId()));
            if (!item.isActive()) {
                throw new IllegalArgumentException("Cannot quote inactive item: " + item.getName());
            }
            String hsn = taxCalculationService.resolveHsnCode(req.hsnCode(), item);
            BigDecimal gstPct = taxCalculationService.resolveEffectiveGstPercent(req.gstPercent(), item, taxCtx);
            TaxCalculationService.LineCalculation calc = taxCalculationService.computeLine(
                    hsn, req.quantity(), req.unitPrice(),
                    req.discountPercent(), req.discountAmount(), gstPct, taxCtx.gstMode());

            QuotationItem line = QuotationItem.builder()
                    .quotation(quotation)
                    .item(item)
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .quantity(req.quantity())
                    .unitPrice(req.unitPrice().setScale(2, RoundingMode.HALF_UP))
                    .lineAmount(calc.taxableAmount())
                    .build();
            TaxCalculationService.applyToLine(line, calc);
            quotation.addItem(line);

            subtotal = subtotal.add(calc.taxableAmount());
            taxTotal = taxTotal.add(calc.taxAmount());
            grandTotal = grandTotal.add(calc.lineTotal());
        }

        quotation.setSubtotal(subtotal.setScale(2, RoundingMode.HALF_UP));
        quotation.setTaxAmount(taxTotal.setScale(2, RoundingMode.HALF_UP));
        quotation.setGstTotals(taxCalculationService.aggregateHeaderTotals(quotation.getItems(), taxCtx.gstMode()));
        quotation.setTotalAmount(grandTotal.setScale(2, RoundingMode.HALF_UP));
    }

    private QuotationResponse mapToResponse(Quotation q) {
        List<QuotationItemResponse> lines = q.getItems().stream()
                .map(it -> new QuotationItemResponse(
                        it.getId(),
                        it.getItem().getId(),
                        it.getItem().getItemCode(),
                        it.getItem().getName(),
                        it.getUnitOfMeasure(),
                        it.getHsnCode() != null ? it.getHsnCode() : it.getItem().getHsnCode(),
                        it.getQuantity(),
                        it.getUnitPrice(),
                        it.getDiscountPercent(),
                        it.getDiscountAmount(),
                        it.getTaxableAmount(),
                        it.getGstPercent(),
                        it.getCgstAmount(),
                        it.getSgstAmount(),
                        it.getIgstAmount(),
                        it.getLineTotal(),
                        it.getLineAmount()
                ))
                .toList();
        GstHeaderTotals gst = q.getGstTotals() != null ? q.getGstTotals() : GstHeaderTotals.zero();
        return new QuotationResponse(
                q.getId(),
                q.getQuoteNumber(),
                q.getRevisionNumber(),
                q.getParentQuotation() != null ? q.getParentQuotation().getId() : null,
                q.getCustomer().getId(),
                q.getCustomer().getCustomerCode(),
                q.getCustomer().getName(),
                q.getDispatchWarehouse() != null ? q.getDispatchWarehouse().getId() : null,
                q.getDispatchWarehouse() != null ? q.getDispatchWarehouse().getWarehouseCode() : null,
                q.getDispatchWarehouse() != null ? q.getDispatchWarehouse().getName() : null,
                q.getQuoteDate(),
                q.getValidUntil(),
                q.getCustomerReference(),
                q.getBillingAddress(),
                q.getShippingAddress(),
                q.getPaymentTerms(),
                q.getNotes(),
                q.getStatus(),
                q.getSubtotal(),
                gst.getDiscountAmount(),
                q.getTaxAmount(),
                gst.getCgstAmount(),
                gst.getSgstAmount(),
                gst.getIgstAmount(),
                gst.getGstMode(),
                taxCalculationService.summarizeByHsn(q.getItems()),
                q.getTotalAmount(),
                q.getCurrency(),
                q.getConvertedSalesOrder() != null ? q.getConvertedSalesOrder().getId() : null,
                q.getConvertedSalesOrder() != null ? q.getConvertedSalesOrder().getOrderNumber() : null,
                q.getItems().size(),
                lines,
                q.getCreatedAt(),
                q.getUpdatedAt()
        );
    }

    private static String clean(String s) {
        if (s == null || s.trim().isEmpty()) return null;
        return s.trim();
    }
}
