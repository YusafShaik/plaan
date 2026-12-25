package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.AwardRfqLinesRequest;
import com.mandren.dto.request.CreatePurchaseOrderRequest;
import com.mandren.dto.request.CreateRfqRequest;
import com.mandren.dto.request.PurchaseOrderItemRequest;
import com.mandren.dto.request.RecordSupplierQuoteRequest;
import com.mandren.dto.response.PurchaseOrderResponse;
import com.mandren.dto.response.RfqComparisonMatrixResponse;
import com.mandren.dto.response.SupplierRfqResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SupplierRfqService {

    private static final String RFQ_PREFIX = "RFQ-";
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final SupplierRfqRepository rfqRepository;
    private final SupplierQuoteRepository quoteRepository;
    private final PurchaseRequisitionRepository requisitionRepository;
    private final OrganizationRepository organizationRepository;
    private final SupplierRepository supplierRepository;
    private final ItemRepository itemRepository;
    private final PurchaseOrderService purchaseOrderService;
    private final PurchaseOrderRepository purchaseOrderRepository;

    @Transactional(readOnly = true)
    public List<SupplierRfqResponse> list(Long orgId) {
        requireOrg(orgId);
        return rfqRepository.findByOrganizationIdOrderByCreatedAtDescIdDesc(orgId)
                .stream()
                .map(this::mapRfq)
                .toList();
    }

    @Transactional(readOnly = true)
    public SupplierRfqResponse getById(Long orgId, Long rfqId) {
        requireOrg(orgId);
        return mapRfq(findRfq(orgId, rfqId));
    }

    @Transactional
    public SupplierRfqResponse createFromRequisition(Long orgId, CreateRfqRequest request) {
        requireOrg(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        PurchaseRequisition pr = requisitionRepository.findByIdAndOrganizationId(request.requisitionId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase requisition not found with id: " + request.requisitionId()));

        if (pr.getStatus() != PurchaseRequisitionStatus.APPROVED) {
            throw new IllegalStateException("Purchase Requisition " + pr.getPrNumber()
                    + " must be APPROVED before generating an RFQ (current: " + pr.getStatus() + ").");
        }
        Optional<SupplierRfq> existingActive = rfqRepository
                .findByOrganizationIdAndRequisitionId(orgId, pr.getId())
                .stream()
                .filter(r -> r.getStatus() != SupplierRfqStatus.CLOSED)
                .findFirst();
        if (existingActive.isPresent()) {
            throw new IllegalStateException("Requisition " + pr.getPrNumber()
                    + " already has " + existingActive.get().getRfqNumber()
                    + ". Invite additional suppliers directly from that RFQ.");
        }

        int nextNum = rfqRepository.findMaxRfqNumberByOrganizationId(orgId) + 1;
        SupplierRfq rfq = SupplierRfq.builder()
                .organization(org)
                .rfqNumber(String.format("%s%03d", RFQ_PREFIX, nextNum))
                .requisition(pr)
                .title(request.title().trim())
                .issueDate(LocalDate.now())
                .responseDeadline(request.responseDeadline())
                .notes(trimOrNull(request.notes()))
                .status(SupplierRfqStatus.OPEN)
                .build();

        Set<Long> seenSuppliers = new LinkedHashSet<>(request.supplierIds());
        for (Long supplierId : seenSuppliers) {
            Supplier s = supplierRepository.findByIdAndOrganizationId(supplierId, orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Supplier not found with id: " + supplierId));
            rfq.getVendors().add(SupplierRfqVendor.builder()
                    .rfq(rfq)
                    .supplier(s)
                    .status("INVITED")
                    .build());
        }

        pr.setStatus(PurchaseRequisitionStatus.RFQ_SENT);
        requisitionRepository.save(pr);
        SupplierRfq saved = rfqRepository.save(rfq);
        log.info("Created RFQ {} for PR {} inviting {} suppliers in org {}",
                saved.getRfqNumber(), pr.getPrNumber(), saved.getVendors().size(), orgId);
        return mapRfq(saved);
    }

    @Transactional
    public SupplierRfqResponse inviteVendors(Long orgId, Long rfqId, List<Long> supplierIds) {
        requireOrg(orgId);
        SupplierRfq rfq = findRfq(orgId, rfqId);
        if (rfq.getStatus() == SupplierRfqStatus.AWARDED || rfq.getStatus() == SupplierRfqStatus.CLOSED) {
            throw new IllegalStateException("Cannot invite suppliers to an " + rfq.getStatus() + " RFQ.");
        }
        if (supplierIds == null || supplierIds.isEmpty()) {
            return mapRfq(rfq);
        }
        Set<Long> alreadyInvited = rfq.getVendors().stream()
                .map(v -> v.getSupplier().getId())
                .collect(Collectors.toSet());
        for (Long supplierId : new LinkedHashSet<>(supplierIds)) {
            if (alreadyInvited.contains(supplierId)) continue;
            Supplier s = supplierRepository.findByIdAndOrganizationId(supplierId, orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Supplier not found with id: " + supplierId));
            rfq.getVendors().add(SupplierRfqVendor.builder()
                    .rfq(rfq)
                    .supplier(s)
                    .status("INVITED")
                    .build());
        }
        return mapRfq(rfqRepository.save(rfq));
    }

    @Transactional
    public SupplierRfqResponse recordQuote(Long orgId, Long rfqId, RecordSupplierQuoteRequest request) {
        requireOrg(orgId);
        SupplierRfq rfq = findRfq(orgId, rfqId);
        if (rfq.getStatus() == SupplierRfqStatus.CLOSED) {
            throw new IllegalStateException("Cannot record quote on a CLOSED RFQ.");
        }
        Supplier supplier = supplierRepository.findByIdAndOrganizationId(request.supplierId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found with id: " + request.supplierId()));

        SupplierQuote quote = quoteRepository.findByRfqIdAndSupplierId(rfqId, supplier.getId()).orElse(null);
        if (quote == null) {
            quote = SupplierQuote.builder()
                    .organization(rfq.getOrganization())
                    .rfq(rfq)
                    .supplier(supplier)
                    .build();
            rfq.getQuotes().add(quote);
        } else {
            quote.getItems().clear();
        }

        quote.setQuoteNumber(trimOrNull(request.quoteNumber()));
        quote.setQuoteDate(LocalDate.now());
        quote.setValidUntil(request.validUntil());
        quote.setPaymentTerms(trimOrNull(request.paymentTerms()));
        quote.setRemarks(trimOrNull(request.remarks()));
        quote.setStatus("SUBMITTED");

        BigDecimal totalLanded = BigDecimal.ZERO;
        for (RecordSupplierQuoteRequest.QuoteLineRequest line : request.items()) {
            Item item = itemRepository.findByIdAndOrganizationId(line.itemId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + line.itemId()));
            BigDecimal qty = line.quantity().setScale(3, RoundingMode.HALF_UP);
            BigDecimal price = line.unitPrice().setScale(2, RoundingMode.HALF_UP);
            BigDecimal gstPct = line.gstPercent() != null ? line.gstPercent().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
            BigDecimal freight = line.freightOrOtherCharges() != null
                    ? line.freightOrOtherCharges().setScale(2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;

            BigDecimal subtotal = qty.multiply(price).setScale(2, RoundingMode.HALF_UP);
            BigDecimal taxAmt = subtotal.multiply(gstPct).divide(HUNDRED, 2, RoundingMode.HALF_UP);
            BigDecimal landed = subtotal.add(taxAmt).add(freight).setScale(2, RoundingMode.HALF_UP);
            totalLanded = totalLanded.add(landed);

            quote.getItems().add(SupplierQuoteItem.builder()
                    .quote(quote)
                    .item(item)
                    .requisitionItemId(line.requisitionItemId())
                    .quantity(qty)
                    .unitPrice(price)
                    .gstPercent(gstPct)
                    .freightOrOtherCharges(freight)
                    .lineSubtotal(subtotal)
                    .lineTaxAmount(taxAmt)
                    .landedTotal(landed)
                    .leadTimeDays(line.leadTimeDays() != null ? Math.max(0, line.leadTimeDays()) : 0)
                    .remarks(trimOrNull(line.remarks()))
                    .awarded(false)
                    .build());
        }
        quote.setTotalLandedCost(totalLanded.setScale(2, RoundingMode.HALF_UP));

        // Ensure supplier is marked QUOTED in vendor list
        rfq.getVendors().stream()
                .filter(v -> v.getSupplier().getId().equals(supplier.getId()))
                .findFirst()
                .ifPresentOrElse(
                        v -> v.setStatus("QUOTED"),
                        () -> rfq.getVendors().add(SupplierRfqVendor.builder()
                                .rfq(rfq)
                                .supplier(supplier)
                                .status("QUOTED")
                                .build())
                );
        if (rfq.getStatus() == SupplierRfqStatus.OPEN) {
            rfq.setStatus(SupplierRfqStatus.QUOTING);
        }

        SupplierRfq saved = rfqRepository.save(rfq);
        return mapRfq(saved);
    }

    @Transactional(readOnly = true)
    public RfqComparisonMatrixResponse getComparisonMatrix(Long orgId, Long rfqId) {
        requireOrg(orgId);
        SupplierRfq rfq = findRfq(orgId, rfqId);
        List<SupplierQuote> quotes = quoteRepository.findByRfqIdOrderByTotalLandedCostAscIdAsc(rfqId);

        List<RfqComparisonMatrixResponse.SupplierColumn> supplierCols = quotes.stream()
                .map(q -> new RfqComparisonMatrixResponse.SupplierColumn(
                        q.getSupplier().getId(),
                        q.getSupplier().getSupplierCode(),
                        q.getSupplier().getName(),
                        q.getId(),
                        q.getQuoteNumber(),
                        q.getTotalLandedCost(),
                        q.getPaymentTerms()
                ))
                .toList();

        List<RfqComparisonMatrixResponse.ItemComparisonRow> rows = new ArrayList<>();
        for (PurchaseRequisitionItem prItem : rfq.getRequisition().getItems()) {
            Long itemId = prItem.getItem().getId();
            List<SupplierQuoteItem> matchingLines = new ArrayList<>();
            for (SupplierQuote q : quotes) {
                for (SupplierQuoteItem qi : q.getItems()) {
                    if (qi.getItem().getId().equals(itemId)) {
                        matchingLines.add(qi);
                    }
                }
            }

            Long lowestCostQuoteItemId = matchingLines.stream()
                    .min(Comparator.comparing(SupplierQuoteItem::getLandedTotal))
                    .map(SupplierQuoteItem::getId)
                    .orElse(null);

            Long fastestLeadQuoteItemId = matchingLines.stream()
                    .min(Comparator.comparingInt(SupplierQuoteItem::getLeadTimeDays)
                            .thenComparing(SupplierQuoteItem::getLandedTotal))
                    .map(SupplierQuoteItem::getId)
                    .orElse(null);

            List<RfqComparisonMatrixResponse.QuoteCell> cells = matchingLines.stream()
                    .map(qi -> new RfqComparisonMatrixResponse.QuoteCell(
                            qi.getId(),
                            qi.getQuote().getSupplier().getId(),
                            qi.getQuote().getSupplier().getName(),
                            qi.getUnitPrice(),
                            qi.getGstPercent(),
                            qi.getLineTaxAmount(),
                            qi.getFreightOrOtherCharges(),
                            qi.getLandedTotal(),
                            qi.getLeadTimeDays(),
                            qi.getId().equals(lowestCostQuoteItemId),
                            qi.getId().equals(fastestLeadQuoteItemId),
                            qi.isAwarded(),
                            qi.getPurchaseOrderId()
                    ))
                    .toList();

            rows.add(new RfqComparisonMatrixResponse.ItemComparisonRow(
                    itemId,
                    prItem.getItem().getItemCode(),
                    prItem.getItem().getName(),
                    prItem.getUnitOfMeasure(),
                    prItem.getQuantity(),
                    lowestCostQuoteItemId,
                    fastestLeadQuoteItemId,
                    cells
            ));
        }

        return new RfqComparisonMatrixResponse(
                rfq.getId(),
                rfq.getRfqNumber(),
                rfq.getTitle(),
                rfq.getRequisition().getId(),
                rfq.getRequisition().getPrNumber(),
                supplierCols,
                rows
        );
    }

    @Transactional
    public List<PurchaseOrderResponse> awardLines(Long orgId, Long rfqId, AwardRfqLinesRequest request) {
        requireOrg(orgId);
        SupplierRfq rfq = findRfq(orgId, rfqId);
        PurchaseRequisition pr = rfq.getRequisition();

        Long warehouseId = request.receivingWarehouseId() != null
                ? request.receivingWarehouseId()
                : pr.getReceivingWarehouse().getId();

        Set<Long> targetIds = new LinkedHashSet<>(request.quoteItemIds());
        Map<Long, List<SupplierQuoteItem>> linesBySupplier = new LinkedHashMap<>();

        for (SupplierQuote q : rfq.getQuotes()) {
            for (SupplierQuoteItem qi : q.getItems()) {
                if (targetIds.contains(qi.getId())) {
                    if (qi.isAwarded()) {
                        throw new IllegalStateException("Quote line for item " + qi.getItem().getItemCode() + " is already awarded.");
                    }
                    linesBySupplier.computeIfAbsent(q.getSupplier().getId(), k -> new ArrayList<>()).add(qi);
                    targetIds.remove(qi.getId());
                }
            }
        }
        if (!targetIds.isEmpty()) {
            throw new ResourceNotFoundException("Quote line(s) not found on RFQ " + rfq.getRfqNumber() + ": " + targetIds);
        }

        List<PurchaseOrderResponse> createdPos = new ArrayList<>();
        LocalDate today = LocalDate.now();
        for (Map.Entry<Long, List<SupplierQuoteItem>> entry : linesBySupplier.entrySet()) {
            Long supplierId = entry.getKey();
            List<SupplierQuoteItem> lines = entry.getValue();
            int maxLead = lines.stream().mapToInt(SupplierQuoteItem::getLeadTimeDays).max().orElse(0);

            List<PurchaseOrderItemRequest> poLines = lines.stream()
                    .map(qi -> new PurchaseOrderItemRequest(
                            qi.getItem().getId(),
                            qi.getQuantity(),
                            qi.getUnitPrice(),
                            null,
                            null,
                            qi.getGstPercent(),
                            qi.getItem().getHsnCode()
                    ))
                    .toList();

            PurchaseOrderResponse poResp = purchaseOrderService.createPurchaseOrder(orgId, new CreatePurchaseOrderRequest(
                    null,
                    supplierId,
                    warehouseId,
                    today,
                    maxLead > 0 ? today.plusDays(maxLead) : pr.getRequiredByDate(),
                    "Awarded from " + rfq.getRfqNumber() + " (" + pr.getPrNumber() + ")",
                    PurchaseOrderStatus.DRAFT,
                    poLines
            ));

            purchaseOrderRepository.findByIdAndOrganizationId(poResp.id(), orgId).ifPresent(poEntity -> {
                poEntity.setPurchaseRequisitionId(pr.getId());
                poEntity.setRfqId(rfq.getId());
                purchaseOrderRepository.save(poEntity);
            });

            for (SupplierQuoteItem qi : lines) {
                qi.setAwarded(true);
                qi.setPurchaseOrderId(poResp.id());
                qi.getQuote().setStatus("AWARDED");
            }

            createdPos.add(purchaseOrderService.getPurchaseOrderById(orgId, poResp.id()));
        }

        rfq.setStatus(SupplierRfqStatus.AWARDED);
        pr.setStatus(PurchaseRequisitionStatus.ORDERED);
        requisitionRepository.save(pr);
        rfqRepository.save(rfq);

        // Close any sibling open RFQs for the same PR so nothing stays dangling.
        for (SupplierRfq sibling : rfqRepository.findByOrganizationIdAndRequisitionId(orgId, pr.getId())) {
            if (!sibling.getId().equals(rfq.getId())
                    && (sibling.getStatus() == SupplierRfqStatus.OPEN
                        || sibling.getStatus() == SupplierRfqStatus.QUOTING)) {
                sibling.setStatus(SupplierRfqStatus.CLOSED);
                rfqRepository.save(sibling);
            }
        }

        log.info("Awarded {} Draft POs from {} (PR {}) in org {}", createdPos.size(), rfq.getRfqNumber(), pr.getPrNumber(), orgId);
        return createdPos;
    }

    @Transactional(readOnly = true)
    public byte[] generateRfqPdf(Long orgId, Long rfqId, Long supplierId) {
        requireOrg(orgId);
        SupplierRfq rfq = findRfq(orgId, rfqId);
        Supplier supplier = supplierRepository.findByIdAndOrganizationId(supplierId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found with id: " + supplierId));
        Organization org = rfq.getOrganization();
        PurchaseRequisition pr = rfq.getRequisition();

        return LinearPdfBuilder.create("Request for Quotation", rfq.getRfqNumber(), org.getName())
                .subtitle(rfq.getTitle())
                .orgMeta(org.getCountry())
                .status(rfq.getStatus().name())
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Issue Date", LinearPdfBuilder.formatDate(rfq.getIssueDate())),
                        LinearPdfBuilder.MetaField.mono("Quote Deadline", LinearPdfBuilder.formatDate(rfq.getResponseDeadline())),
                        LinearPdfBuilder.MetaField.mono("PR Ref", pr.getPrNumber()),
                        LinearPdfBuilder.MetaField.mono("Required By", LinearPdfBuilder.formatDate(pr.getRequiredByDate()))
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of(
                                "Supplier",
                                supplier.getName() + " (" + supplier.getSupplierCode() + ")",
                                supplier.getAddress(),
                                supplier.getEmail()
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Ship To Warehouse",
                                pr.getReceivingWarehouse().getName() + " (" + pr.getReceivingWarehouse().getWarehouseCode() + ")",
                                pr.getReceivingWarehouse().getAddress(),
                                pr.getDepartment() != null ? "Dept: " + pr.getDepartment() : null
                        )
                )
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 6f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("ITEM", 48f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("HSN", 14f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("UOM", 12f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("REQUESTED QTY", 20f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            int idx = 1;
                            for (PurchaseRequisitionItem line : pr.getItems()) {
                                writer.addRow(
                                        LinearPdfBuilder.muted(String.valueOf(idx++)),
                                        LinearPdfBuilder.item(line.getItem().getName(), line.getItem().getItemCode()),
                                        LinearPdfBuilder.mono(line.getItem().getHsnCode() != null ? line.getItem().getHsnCode() : "—"),
                                        LinearPdfBuilder.mono(line.getUnitOfMeasure()),
                                        LinearPdfBuilder.numBold(LinearPdfBuilder.formatQty(line.getQuantity()))
                                );
                            }
                        }
                )
                .notes("RFQ Terms & Instructions", rfq.getNotes())
                .signatures("Procurement Buyer", "Supplier Authorized Signatory")
                .build();
    }

    private SupplierRfq findRfq(Long orgId, Long rfqId) {
        return rfqRepository.findByIdAndOrganizationId(rfqId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("RFQ not found with id: " + rfqId));
    }

    private SupplierRfqResponse mapRfq(SupplierRfq rfq) {
        List<SupplierRfqResponse.InvitedVendor> vendors = rfq.getVendors().stream()
                .map(v -> new SupplierRfqResponse.InvitedVendor(
                        v.getSupplier().getId(),
                        v.getSupplier().getSupplierCode(),
                        v.getSupplier().getName(),
                        v.getStatus(),
                        v.getSentAt()
                ))
                .toList();

        List<SupplierRfqResponse.SupplierQuoteResponse> quotes = rfq.getQuotes().stream()
                .map(q -> new SupplierRfqResponse.SupplierQuoteResponse(
                        q.getId(),
                        q.getSupplier().getId(),
                        q.getSupplier().getSupplierCode(),
                        q.getSupplier().getName(),
                        q.getQuoteNumber(),
                        q.getQuoteDate(),
                        q.getValidUntil(),
                        q.getPaymentTerms(),
                        q.getRemarks(),
                        q.getTotalLandedCost(),
                        q.getStatus(),
                        q.getItems().stream()
                                .map(qi -> new SupplierRfqResponse.QuoteItemLine(
                                        qi.getId(),
                                        qi.getItem().getId(),
                                        qi.getItem().getItemCode(),
                                        qi.getItem().getName(),
                                        qi.getRequisitionItemId(),
                                        qi.getQuantity(),
                                        qi.getUnitPrice(),
                                        qi.getGstPercent(),
                                        qi.getFreightOrOtherCharges(),
                                        qi.getLineSubtotal(),
                                        qi.getLineTaxAmount(),
                                        qi.getLandedTotal(),
                                        qi.getLeadTimeDays(),
                                        qi.getRemarks(),
                                        qi.isAwarded(),
                                        qi.getPurchaseOrderId()
                                ))
                                .toList()
                ))
                .toList();

        return new SupplierRfqResponse(
                rfq.getId(),
                rfq.getRfqNumber(),
                rfq.getRequisition().getId(),
                rfq.getRequisition().getPrNumber(),
                rfq.getTitle(),
                rfq.getIssueDate(),
                rfq.getResponseDeadline(),
                rfq.getNotes(),
                rfq.getStatus(),
                vendors,
                quotes,
                rfq.getCreatedAt(),
                rfq.getUpdatedAt()
        );
    }

    private static void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }

    private static String trimOrNull(String val) {
        if (val == null || val.isBlank()) return null;
        return val.trim();
    }
}
