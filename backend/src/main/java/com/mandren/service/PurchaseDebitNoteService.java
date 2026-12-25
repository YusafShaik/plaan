package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateRtvDebitNoteRequest;
import com.mandren.dto.response.HsnTaxSummaryResponse;
import com.mandren.dto.response.PurchaseDebitNoteResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class PurchaseDebitNoteService {

    private static final String PDN_PREFIX = "PDN-";

    private final PurchaseDebitNoteRepository debitNoteRepository;
    private final OrganizationRepository organizationRepository;
    private final SupplierRepository supplierRepository;
    private final PurchaseInvoiceRepository purchaseInvoiceRepository;
    private final IncomingInspectionRepository incomingInspectionRepository;
    private final WarehouseRepository warehouseRepository;
    private final ItemRepository itemRepository;
    private final StockLockService stockLockService;
    private final StockAvailabilityService stockAvailabilityService;
    private final InventoryValuationService inventoryValuationService;
    private final TaxCalculationService taxCalculationService;
    private final AccountingPostingService accountingPostingService;

    @Transactional(readOnly = true)
    public List<PurchaseDebitNoteResponse> list(Long orgId) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        return debitNoteRepository.findByOrganizationIdOrderByCreatedAtDescIdDesc(orgId)
                .stream()
                .map(this::map)
                .toList();
    }

    @Transactional(readOnly = true)
    public PurchaseDebitNoteResponse getById(Long orgId, Long id) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        return map(find(orgId, id));
    }

    /**
     * Posts a Return-to-Vendor (RTV) under StockLock, deducts returned stock (and clears IQC rejected hold
     * when linked to IncomingInspection), computes line-level GST, and reduces linked Supplier AP balance.
     */
    @Transactional
    public PurchaseDebitNoteResponse createRtvDebitNote(Long orgId, CreateRtvDebitNoteRequest req) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

        IncomingInspection iqc = req.incomingInspectionId() != null
                ? incomingInspectionRepository.findByIdAndOrganizationId(req.incomingInspectionId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Incoming inspection not found"))
                : null;

        PurchaseInvoice invoice = req.purchaseInvoiceId() != null
                ? purchaseInvoiceRepository.findByIdAndOrganizationId(req.purchaseInvoiceId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Purchase invoice not found"))
                : null;
        if (invoice == null && iqc != null && iqc.getGoodsReceipt() != null) {
            invoice = purchaseInvoiceRepository
                    .findFirstByOrganizationIdAndGoodsReceiptIdAndStatusOrderByIdDesc(
                            orgId, iqc.getGoodsReceipt().getId(), PurchaseInvoiceStatus.POSTED)
                    .orElse(null);
        }

        Supplier supplier = iqc != null
                ? iqc.getSupplier()
                : (req.supplierId() != null
                        ? supplierRepository.findByIdAndOrganizationId(req.supplierId(), orgId)
                                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found"))
                        : (invoice != null ? invoice.getSupplier() : null));
        if (supplier == null) {
            throw new IllegalArgumentException("Supplier is required for Return-to-Vendor Debit Note.");
        }
        if (iqc != null && req.supplierId() != null && !iqc.getSupplier().getId().equals(req.supplierId())) {
            throw new IllegalArgumentException("Supplier must match the selected Incoming Inspection (" + iqc.getSupplier().getName() + ").");
        }

        Warehouse warehouse = iqc != null
                ? iqc.getWarehouse()
                : (req.warehouseId() != null
                        ? warehouseRepository.findByIdAndOrganizationId(req.warehouseId(), orgId)
                                .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found"))
                        : (invoice != null && invoice.getGoodsReceipt() != null && invoice.getGoodsReceipt().getPurchaseOrder() != null
                                ? invoice.getGoodsReceipt().getPurchaseOrder().getReceivingWarehouse() : null));
        if (warehouse == null) {
            throw new IllegalArgumentException("Warehouse is required to deduct RTV returned stock.");
        }
        if (iqc != null && req.warehouseId() != null && !iqc.getWarehouse().getId().equals(req.warehouseId())) {
            throw new IllegalArgumentException("Return warehouse must match the selected Incoming Inspection (" + iqc.getWarehouse().getName() + ").");
        }

        LocalDate noteDate = req.debitNoteDate() != null ? req.debitNoteDate() : LocalDate.now();
        int nextNum = debitNoteRepository.findMaxDebitNoteNumberByOrganizationId(orgId) + 1;
        String dnNumber = String.format("%s%03d", PDN_PREFIX, nextNum);

        PurchaseDebitNote dn = PurchaseDebitNote.builder()
                .organization(org)
                .debitNoteNumber(dnNumber)
                .debitNoteDate(noteDate)
                .supplier(supplier)
                .purchaseInvoice(invoice)
                .goodsReceipt(iqc != null ? iqc.getGoodsReceipt() : (invoice != null ? invoice.getGoodsReceipt() : null))
                .incomingInspection(iqc)
                .warehouse(warehouse)
                .reason(req.reason().trim())
                .notes(req.notes() != null && !req.notes().isBlank() ? req.notes().trim() : null)
                .status(PurchaseDebitNoteStatus.POSTED)
                .build();

        TaxCalculationService.OrgTaxContext taxCtx = taxCalculationService.resolveContext(orgId, supplier.getTaxId());
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal taxTotal = BigDecimal.ZERO;
        BigDecimal grandTotal = BigDecimal.ZERO;

        List<CreateRtvDebitNoteRequest.RtvLineRequest> sortedLines = req.items().stream()
                .sorted(Comparator.comparing(CreateRtvDebitNoteRequest.RtvLineRequest::itemId))
                .toList();

        for (CreateRtvDebitNoteRequest.RtvLineRequest lineReq : sortedLines) {
            Item item = itemRepository.findByIdAndOrganizationId(lineReq.itemId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + lineReq.itemId()));
            BigDecimal qty = lineReq.quantity().setScale(3, RoundingMode.HALF_UP);

            // Lock item-warehouse pair before inspecting stock or deducting
            stockLockService.lockItemWarehouse(org, item, warehouse);

            if (iqc != null) {
                if (!iqc.getItem().getId().equals(item.getId())) {
                    throw new IllegalArgumentException(
                            "Returned item must match the selected Incoming Inspection (" + iqc.getItem().getName() + ").");
                }
                BigDecimal rej = iqc.getRejectedQuantity() != null ? iqc.getRejectedQuantity() : BigDecimal.ZERO;
                BigDecimal prevRtv = iqc.getRtvReturnedQuantity() != null ? iqc.getRtvReturnedQuantity() : BigDecimal.ZERO;
                BigDecimal remainingRejected = rej.subtract(prevRtv).max(BigDecimal.ZERO);
                if (remainingRejected.compareTo(BigDecimal.ZERO) <= 0) {
                    throw new IllegalArgumentException(
                            "All rejected units for " + iqc.getInspectionNumber() + " have already been returned to vendor.");
                }
                if (qty.compareTo(remainingRejected) > 0) {
                    throw new IllegalArgumentException(
                            "RTV quantity " + qty + " exceeds remaining rejected IQC quantity (" + remainingRejected + ").");
                }
                iqc.setRtvReturnedQuantity(prevRtv.add(qty).setScale(3, RoundingMode.HALF_UP));
                incomingInspectionRepository.save(iqc);
            } else {
                BigDecimal avail = stockAvailabilityService.getAvailable(orgId, item.getId(), warehouse.getId());
                if (avail.compareTo(qty) < 0) {
                    throw new IllegalArgumentException("Insufficient available stock for RTV of " + item.getItemCode()
                            + " (need " + qty + ", available " + avail + ").");
                }
            }

            PurchaseInvoiceItem invLine = null;
            if (lineReq.purchaseInvoiceItemId() != null && invoice != null) {
                invLine = invoice.getItems().stream()
                        .filter(it -> it.getId().equals(lineReq.purchaseInvoiceItemId()))
                        .findFirst().orElse(null);
            } else if (invoice != null) {
                invLine = invoice.getItems().stream()
                        .filter(it -> it.getItem().getId().equals(item.getId()))
                        .findFirst().orElse(null);
            }

            BigDecimal unitPrice = (lineReq.unitPrice() != null && lineReq.unitPrice().compareTo(BigDecimal.ZERO) > 0)
                    ? lineReq.unitPrice().setScale(2, RoundingMode.HALF_UP)
                    : (invLine != null && invLine.getUnitPrice() != null
                            ? invLine.getUnitPrice()
                            : (iqc != null && iqc.getGoodsReceiptItem() != null && iqc.getGoodsReceiptItem().getPurchaseOrderItem() != null
                                    ? iqc.getGoodsReceiptItem().getPurchaseOrderItem().getUnitPrice()
                                    : (lineReq.unitPrice() != null
                                            ? lineReq.unitPrice().setScale(2, RoundingMode.HALF_UP)
                                            : inventoryValuationService.getCurrentWeightedUnitCost(orgId, item.getId(), warehouse.getId()))));

            BigDecimal reqGst = lineReq.gstPercent() != null
                    ? lineReq.gstPercent()
                    : (invLine != null ? invLine.getGstPercent() : null);
            String hsn = taxCalculationService.resolveHsnCode(
                    lineReq.hsnCode() != null ? lineReq.hsnCode() : (invLine != null ? invLine.getHsnCode() : null),
                    item);
            BigDecimal gstPct = taxCalculationService.resolveEffectiveGstPercent(reqGst, item, taxCtx);

            TaxCalculationService.LineCalculation calc = taxCalculationService.computeLine(
                    hsn, qty, unitPrice, BigDecimal.ZERO, BigDecimal.ZERO, gstPct, taxCtx.gstMode());

            PurchaseDebitNoteItem dnItem = PurchaseDebitNoteItem.builder()
                    .item(item)
                    .purchaseInvoiceItemId(invLine != null ? invLine.getId() : null)
                    .quantity(qty)
                    .unitPrice(unitPrice)
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .lineAmount(calc.taxableAmount())
                    .build();
            TaxCalculationService.applyToLine(dnItem, calc);
            dn.addItem(dnItem);

            subtotal = subtotal.add(calc.taxableAmount());
            taxTotal = taxTotal.add(calc.taxAmount());
            grandTotal = grandTotal.add(calc.lineTotal());

            // Deduct RTV stock physically via OUTBOUND_RTV movement
            inventoryValuationService.recordOutbound(StockMovement.builder()
                    .organization(org)
                    .item(item)
                    .warehouse(warehouse)
                    .movementType("OUTBOUND_RTV")
                    .quantity(qty)
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .movementDate(noteDate)
                    .referenceNumber(dnNumber)
                    .lotCode(iqc != null && iqc.getGoodsReceiptItem() != null ? iqc.getGoodsReceiptItem().getLotCode() : null)
                    .build());
        }

        dn.setSubtotal(subtotal.setScale(2, RoundingMode.HALF_UP));
        dn.setTaxAmount(taxTotal.setScale(2, RoundingMode.HALF_UP));
        dn.setGstTotals(taxCalculationService.aggregateHeaderTotals(dn.getItems(), taxCtx.gstMode()));
        dn.setTotalAmount(grandTotal.setScale(2, RoundingMode.HALF_UP));

        // Reduce linked Supplier AP outstanding balance directly on PurchaseInvoice
        if (invoice != null && invoice.getStatus() == PurchaseInvoiceStatus.POSTED) {
            BigDecimal out = invoice.getOutstandingAmount() != null ? invoice.getOutstandingAmount() : BigDecimal.ZERO;
            BigDecimal reduced = out.subtract(dn.getTotalAmount()).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            invoice.setOutstandingAmount(reduced);
            purchaseInvoiceRepository.save(invoice);
        }

        PurchaseDebitNote saved = debitNoteRepository.save(dn);
        accountingPostingService.postPurchaseDebitNote(saved);
        log.info("Posted RTV Purchase Debit Note {} total={} reducing supplier {} AP in org {}",
                saved.getDebitNoteNumber(), saved.getTotalAmount(), supplier.getSupplierCode(), orgId);
        return map(saved);
    }

    @Transactional(readOnly = true)
    public byte[] generatePdf(Long orgId, Long id) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        PurchaseDebitNote dn = find(orgId, id);
        Organization org = dn.getOrganization();
        Supplier sup = dn.getSupplier();
        String cur = LinearPdfBuilder.normalizeCurrencyCode(org.getBaseCurrency());

        return LinearPdfBuilder.create("Purchase Debit Note (RTV)", dn.getDebitNoteNumber(), org.getName())
                .subtitle("Return to Vendor & GST Tax Adjustment")
                .orgMeta(org.getCountry())
                .status(dn.getStatus().name())
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Date", LinearPdfBuilder.formatDate(dn.getDebitNoteDate())),
                        LinearPdfBuilder.MetaField.mono("GST Mode", dn.getGstTotals() != null && dn.getGstTotals().getGstMode() != null ? dn.getGstTotals().getGstMode() : "—"),
                        LinearPdfBuilder.MetaField.mono("Invoice Ref", dn.getPurchaseInvoice() != null ? dn.getPurchaseInvoice().getInvoiceNumber() : "—"),
                        LinearPdfBuilder.MetaField.mono("Warehouse", dn.getWarehouse() != null ? dn.getWarehouse().getName() : "—")
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of(
                                "Supplier (Debited)",
                                sup.getName() + " (" + sup.getSupplierCode() + ")",
                                sup.getTaxId() != null ? "GSTIN / Tax ID: " + sup.getTaxId() : null,
                                sup.getAddress()
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Return Reason",
                                dn.getReason(),
                                dn.getIncomingInspection() != null ? "Source IQC: " + dn.getIncomingInspection().getInspectionNumber() : null,
                                dn.getNotes()
                        )
                )
                .heroCallout(LinearPdfBuilder.formatMoney(dn.getTotalAmount(), cur) + " debited against supplier AP")
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 6f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("ITEM", 34f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("HSN", 12f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("QTY", 11f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("RATE", 12f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("TAX", 11f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("TOTAL", 14f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            int idx = 1;
                            for (PurchaseDebitNoteItem line : dn.getItems()) {
                                writer.addRow(
                                        LinearPdfBuilder.muted(String.valueOf(idx++)),
                                        LinearPdfBuilder.item(line.getItem().getName(), line.getItem().getItemCode()),
                                        LinearPdfBuilder.mono(line.getHsnCode() != null ? line.getHsnCode() : "—"),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatQty(line.getQuantity())),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(line.getUnitPrice(), cur)),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(line.getTotalTaxAmount(), cur)),
                                        LinearPdfBuilder.numBold(LinearPdfBuilder.formatMoney(line.getLineTotal(), cur))
                                );
                            }
                        }
                )
                .notesAndTotals(
                        "Remarks",
                        dn.getNotes(),
                        LinearPdfBuilder.TotalLine.row("Subtotal", LinearPdfBuilder.formatMoney(dn.getSubtotal(), cur)),
                        LinearPdfBuilder.TotalLine.row("Total GST", LinearPdfBuilder.formatMoney(dn.getTaxAmount(), cur)),
                        LinearPdfBuilder.TotalLine.grandTotal("Debit Note Total", LinearPdfBuilder.formatMoney(dn.getTotalAmount(), cur))
                )
                .signatures("Stores Return", "Authorized Signatory")
                .build();
    }

    private PurchaseDebitNote find(Long orgId, Long id) {
        return debitNoteRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase debit note not found with id: " + id));
    }

    private PurchaseDebitNoteResponse map(PurchaseDebitNote dn) {
        GstHeaderTotals gst = dn.getGstTotals() != null ? dn.getGstTotals() : GstHeaderTotals.zero();
        List<HsnTaxSummaryResponse> hsnSummary = taxCalculationService.summarizeByHsn(dn.getItems());
        List<PurchaseDebitNoteResponse.Line> lines = dn.getItems().stream()
                .map(l -> new PurchaseDebitNoteResponse.Line(
                        l.getId(),
                        l.getItem().getId(),
                        l.getItem().getItemCode(),
                        l.getItem().getName(),
                        l.getHsnCode(),
                        l.getQuantity(),
                        l.getUnitPrice(),
                        l.getUnitOfMeasure(),
                        l.getTaxableAmount(),
                        l.getGstPercent(),
                        l.getTotalTaxAmount(),
                        l.getLineTotal()
                ))
                .toList();
        return new PurchaseDebitNoteResponse(
                dn.getId(),
                dn.getDebitNoteNumber(),
                dn.getDebitNoteDate(),
                dn.getSupplier().getId(),
                dn.getSupplier().getSupplierCode(),
                dn.getSupplier().getName(),
                dn.getPurchaseInvoice() != null ? dn.getPurchaseInvoice().getId() : null,
                dn.getPurchaseInvoice() != null ? dn.getPurchaseInvoice().getInvoiceNumber() : null,
                dn.getGoodsReceipt() != null ? dn.getGoodsReceipt().getId() : null,
                dn.getIncomingInspection() != null ? dn.getIncomingInspection().getId() : null,
                dn.getWarehouse() != null ? dn.getWarehouse().getId() : null,
                dn.getWarehouse() != null ? dn.getWarehouse().getName() : null,
                dn.getReason(),
                dn.getNotes(),
                dn.getSubtotal(),
                dn.getTaxAmount(),
                gst.getCgstAmount(),
                gst.getSgstAmount(),
                gst.getIgstAmount(),
                gst.getGstMode(),
                hsnSummary,
                dn.getTotalAmount(),
                dn.getStatus(),
                lines,
                dn.getCreatedAt(),
                dn.getUpdatedAt()
        );
    }
}
