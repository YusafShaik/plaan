package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.response.DispatchOrderResponse;
import com.mandren.dto.response.SalesInvoiceResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.DispatchOrderService;
import com.mandren.service.GstComplianceService;
import com.mandren.service.SalesInvoiceService;
import com.mandren.service.gst.GstGspClient;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;

@Service
@RequiredArgsConstructor
public class GstComplianceServiceImpl implements GstComplianceService {

    private static final DateTimeFormatter GSTN_DATE = DateTimeFormatter.ofPattern("dd-MM-yyyy");

    private final SalesInvoiceRepository salesInvoiceRepository;
    private final SalesCreditNoteRepository salesCreditNoteRepository;
    private final PurchaseInvoiceRepository purchaseInvoiceRepository;
    private final DispatchOrderRepository dispatchOrderRepository;
    private final GstGspConfigRepository gstGspConfigRepository;
    private final OrganizationRepository organizationRepository;
    private final GstGspClient gstGspClient;
    private final SalesInvoiceService salesInvoiceService;
    private final DispatchOrderService dispatchOrderService;

    @Override
    @Transactional
    public SalesInvoiceResponse generateEinvoice(Long orgId, Long invoiceId) {
        requireOrg(orgId);
        SalesInvoice invoice = salesInvoiceRepository.findByIdAndOrganizationId(invoiceId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales invoice not found with id: " + invoiceId));
        if (invoice.getStatus() != SalesInvoiceStatus.POSTED) {
            throw new IllegalArgumentException("e-Invoice can only be generated for POSTED sales invoices");
        }
        if (invoice.getEinvoiceStatus() == EinvoiceStatus.GENERATED && invoice.getIrn() != null) {
            throw new IllegalArgumentException("e-Invoice IRN is already generated for this invoice");
        }

        GstGspConfig config = gstGspConfigRepository.findByOrganizationId(orgId).orElse(null);
        GstGspClient.EinvoiceResult result = gstGspClient.generateEinvoice(invoice, config);

        invoice.setIrn(result.irn());
        invoice.setAckNumber(result.ackNumber());
        invoice.setAckDate(result.ackDate());
        invoice.setSignedQrCode(result.signedQrCode());
        invoice.setEinvoiceStatus(EinvoiceStatus.GENERATED);
        invoice.setEinvoiceCancelledAt(null);
        invoice.setEinvoiceCancelReason(null);
        salesInvoiceRepository.save(invoice);

        return salesInvoiceService.getSalesInvoiceById(orgId, invoiceId);
    }

    @Override
    @Transactional
    public SalesInvoiceResponse cancelEinvoice(Long orgId, Long invoiceId, String reason) {
        requireOrg(orgId);
        SalesInvoice invoice = salesInvoiceRepository.findByIdAndOrganizationId(invoiceId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales invoice not found with id: " + invoiceId));
        if (invoice.getEinvoiceStatus() != EinvoiceStatus.GENERATED || invoice.getIrn() == null) {
            throw new IllegalArgumentException("No active e-Invoice IRN found to cancel");
        }
        if (invoice.getAckDate() != null && Duration.between(invoice.getAckDate(), LocalDateTime.now()).toHours() >= 24) {
            throw new IllegalArgumentException("NIC allows e-Invoice cancellation only within 24 hours of IRN generation");
        }

        GstGspConfig config = gstGspConfigRepository.findByOrganizationId(orgId).orElse(null);
        String cancelReason = (reason != null && !reason.isBlank()) ? reason.trim() : "Data entry mistake";
        gstGspClient.cancelEinvoice(invoice, cancelReason, config);

        invoice.setEinvoiceStatus(EinvoiceStatus.CANCELLED);
        invoice.setEinvoiceCancelledAt(LocalDateTime.now());
        invoice.setEinvoiceCancelReason(cancelReason);
        salesInvoiceRepository.save(invoice);

        return salesInvoiceService.getSalesInvoiceById(orgId, invoiceId);
    }

    @Override
    @Transactional
    public DispatchOrderResponse generateEwayBill(Long orgId, Long dispatchId, GenerateEwayBillRequest request) {
        requireOrg(orgId);
        DispatchOrder dispatch = dispatchOrderRepository.findByIdAndOrganizationId(dispatchId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Dispatch order not found with id: " + dispatchId));
        if (dispatch.getStatus() != DispatchOrderStatus.POSTED) {
            throw new IllegalArgumentException("e-Way Bill can only be generated for POSTED dispatch orders");
        }
        if (request != null) {
            if (request.transporterId() != null && !request.transporterId().isBlank()) {
                dispatch.setTransporterId(request.transporterId().trim());
            }
            if (request.vehicleNumber() != null && !request.vehicleNumber().isBlank()) {
                dispatch.setVehicleNumber(request.vehicleNumber().trim());
            }
        }

        GstGspConfig config = gstGspConfigRepository.findByOrganizationId(orgId).orElse(null);
        Integer distanceKm = request != null ? request.distanceKm() : null;
        GstGspClient.EwayBillResult result = gstGspClient.generateEwayBill(dispatch, distanceKm, config);

        dispatch.setEwayBillNumber(result.ewayBillNumber());
        dispatch.setEwayBillValidUntil(result.validUntil());
        dispatchOrderRepository.save(dispatch);

        return dispatchOrderService.getDispatchOrderById(orgId, dispatchId);
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> exportGstr1(Long orgId, String month) {
        requireOrg(orgId);
        YearMonth ym = parseMonth(month);
        LocalDate start = ym.atDay(1);
        LocalDate end = ym.atEndOfMonth();
        String fp = String.format("%02d%04d", ym.getMonthValue(), ym.getYear());
        String sellerGstin = resolveGstin(orgId);

        List<SalesInvoice> invoices = salesInvoiceRepository
                .findByOrganizationIdAndStatusAndInvoiceDateBetween(orgId, SalesInvoiceStatus.POSTED, start, end);
        List<SalesCreditNote> creditNotes = salesCreditNoteRepository
                .findByOrganizationIdAndStatusAndCreditNoteDateBetween(orgId, SalesCreditNoteStatus.POSTED, start, end);

        // shortcut: customers have no ship-to state field, so B2C place of supply uses the seller's state.
        String sellerState = sellerGstin.substring(0, 2);
        Map<String, List<Map<String, Object>>> b2bByGstin = new LinkedHashMap<>();
        Map<String, B2csAccum> b2csMap = new LinkedHashMap<>();
        Map<String, HsnAccum> hsnMap = new LinkedHashMap<>();

        for (SalesInvoice inv : invoices) {
            String ctin = buyerGstin(inv.getCustomer());
            List<Map<String, Object>> itms = new ArrayList<>();
            int num = 1;
            for (SalesInvoiceItem item : inv.getItems()) {
                BigDecimal txval = nz(item.getTaxableAmount() != null ? item.getTaxableAmount() : item.getLineAmount());
                BigDecimal cgst = nz(item.getCgstAmount());
                BigDecimal sgst = nz(item.getSgstAmount());
                BigDecimal igst = nz(item.getIgstAmount());
                BigDecimal rt = nz(item.getGstPercent());

                itms.add(Map.of(
                        "num", num++,
                        "itm_det", Map.of(
                                "rt", rt,
                                "txval", txval,
                                "camt", cgst,
                                "samt", sgst,
                                "iamt", igst
                        )
                ));

                String hsn = item.getHsnCode() != null && !item.getHsnCode().isBlank() ? item.getHsnCode() : "9999";
                String uqc = item.getUnitOfMeasure() != null ? item.getUnitOfMeasure() : "NOS";
                HsnAccum acc = hsnMap.computeIfAbsent(hsn + "|" + uqc, k -> new HsnAccum(hsn, uqc));
                acc.qty = acc.qty.add(nz(item.getQuantity()));
                acc.val = acc.val.add(nz(item.getLineTotal() != null ? item.getLineTotal() : item.getLineAmount()));
                acc.txval = acc.txval.add(txval);
                acc.camt = acc.camt.add(cgst);
                acc.samt = acc.samt.add(sgst);
                acc.iamt = acc.iamt.add(igst);

                if (ctin == null) {
                    b2csMap.computeIfAbsent(sellerState + "|" + rt.stripTrailingZeros().toPlainString(),
                            k -> new B2csAccum(sellerState, rt)).add(txval, cgst, sgst, igst);
                }
            }
            if (ctin == null) {
                continue;
            }

            Map<String, Object> invEntry = new LinkedHashMap<>();
            invEntry.put("inum", inv.getInvoiceNumber());
            invEntry.put("idt", inv.getInvoiceDate().format(GSTN_DATE));
            invEntry.put("val", nz(inv.getTotalAmount()));
            invEntry.put("pos", ctin.substring(0, 2));
            invEntry.put("rchrg", "N");
            invEntry.put("inv_typ", "R");
            if (inv.getIrn() != null) {
                invEntry.put("irn", inv.getIrn());
            }
            invEntry.put("itms", itms);
            b2bByGstin.computeIfAbsent(ctin, k -> new ArrayList<>()).add(invEntry);
        }

        List<Map<String, Object>> b2bList = new ArrayList<>();
        b2bByGstin.forEach((ctin, invList) -> b2bList.add(Map.of("ctin", ctin, "inv", invList)));

        // CDNR (Credit Notes)
        Map<String, List<Map<String, Object>>> cdnrByGstin = new LinkedHashMap<>();
        for (SalesCreditNote cn : creditNotes) {
            String ctin = buyerGstin(cn.getCustomer());
            GstHeaderTotals gst = cn.getGstTotals() != null ? cn.getGstTotals() : GstHeaderTotals.zero();
            if (ctin == null) {
                // B2C credit notes are netted into b2cs at their effective rate.
                BigDecimal txval = nz(cn.getSubtotal());
                BigDecimal tax = nz(gst.getCgstAmount()).add(nz(gst.getSgstAmount())).add(nz(gst.getIgstAmount()));
                BigDecimal rt = txval.signum() > 0
                        ? tax.multiply(BigDecimal.valueOf(100)).divide(txval, 0, java.math.RoundingMode.HALF_UP)
                        : BigDecimal.ZERO;
                b2csMap.computeIfAbsent(sellerState + "|" + rt.toPlainString(), k -> new B2csAccum(sellerState, rt))
                        .add(txval.negate(), nz(gst.getCgstAmount()).negate(), nz(gst.getSgstAmount()).negate(), nz(gst.getIgstAmount()).negate());
                continue;
            }
            Map<String, Object> nt = new LinkedHashMap<>();
            nt.put("nt_num", cn.getCreditNoteNumber());
            nt.put("nt_dt", cn.getCreditNoteDate().format(GSTN_DATE));
            nt.put("ntty", "C");
            nt.put("val", nz(cn.getAmount()));
            nt.put("txval", nz(cn.getSubtotal()));
            nt.put("camt", nz(gst.getCgstAmount()));
            nt.put("samt", nz(gst.getSgstAmount()));
            nt.put("iamt", nz(gst.getIgstAmount()));
            cdnrByGstin.computeIfAbsent(ctin, k -> new ArrayList<>()).add(nt);
        }
        List<Map<String, Object>> cdnrList = new ArrayList<>();
        cdnrByGstin.forEach((ctin, ntList) -> cdnrList.add(Map.of("ctin", ctin, "nt", ntList)));

        // HSN Summary
        List<Map<String, Object>> hsnData = new ArrayList<>();
        int hsnNum = 1;
        for (HsnAccum acc : hsnMap.values()) {
            hsnData.add(Map.of(
                    "num", hsnNum++,
                    "hsn_sc", acc.hsn,
                    "uqc", acc.uqc,
                    "qty", acc.qty,
                    "val", acc.val,
                    "txval", acc.txval,
                    "camt", acc.camt,
                    "samt", acc.samt,
                    "iamt", acc.iamt
            ));
        }

        Map<String, Object> gstr1 = new LinkedHashMap<>();
        gstr1.put("gstin", sellerGstin);
        gstr1.put("fp", fp);
        gstr1.put("b2b", b2bList);
        gstr1.put("b2cs", b2csMap.values().stream().map(a -> Map.<String, Object>of(
                "sply_ty", a.igst.signum() != 0 ? "INTER" : "INTRA",
                "pos", a.pos,
                "typ", "OE",
                "rt", a.rt,
                "txval", a.txval,
                "iamt", a.igst,
                "camt", a.cgst,
                "samt", a.sgst,
                "csamt", BigDecimal.ZERO
        )).toList());
        gstr1.put("cdnr", cdnrList);
        gstr1.put("hsn", Map.of("data", hsnData));
        return gstr1;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> exportGstr3b(Long orgId, String month) {
        requireOrg(orgId);
        YearMonth ym = parseMonth(month);
        LocalDate start = ym.atDay(1);
        LocalDate end = ym.atEndOfMonth();
        String retPeriod = String.format("%02d%04d", ym.getMonthValue(), ym.getYear());

        List<SalesInvoice> invoices = salesInvoiceRepository
                .findByOrganizationIdAndStatusAndInvoiceDateBetween(orgId, SalesInvoiceStatus.POSTED, start, end);
        List<SalesCreditNote> creditNotes = salesCreditNoteRepository
                .findByOrganizationIdAndStatusAndCreditNoteDateBetween(orgId, SalesCreditNoteStatus.POSTED, start, end);
        List<PurchaseInvoice> purchases = purchaseInvoiceRepository
                .findByOrganizationIdAndStatusAndInvoiceDateBetween(orgId, PurchaseInvoiceStatus.POSTED, start, end);

        BigDecimal outTxval = BigDecimal.ZERO, outCgst = BigDecimal.ZERO, outSgst = BigDecimal.ZERO, outIgst = BigDecimal.ZERO;
        for (SalesInvoice inv : invoices) {
            GstHeaderTotals g = inv.getGstTotals() != null ? inv.getGstTotals() : GstHeaderTotals.zero();
            outTxval = outTxval.add(nz(inv.getSubtotal()));
            outCgst = outCgst.add(nz(g.getCgstAmount()));
            outSgst = outSgst.add(nz(g.getSgstAmount()));
            outIgst = outIgst.add(nz(g.getIgstAmount()));
        }
        for (SalesCreditNote cn : creditNotes) {
            GstHeaderTotals g = cn.getGstTotals() != null ? cn.getGstTotals() : GstHeaderTotals.zero();
            outTxval = outTxval.subtract(nz(cn.getSubtotal()));
            outCgst = outCgst.subtract(nz(g.getCgstAmount()));
            outSgst = outSgst.subtract(nz(g.getSgstAmount()));
            outIgst = outIgst.subtract(nz(g.getIgstAmount()));
        }

        BigDecimal itcCgst = BigDecimal.ZERO, itcSgst = BigDecimal.ZERO, itcIgst = BigDecimal.ZERO;
        for (PurchaseInvoice pi : purchases) {
            GstHeaderTotals g = pi.getGstTotals() != null ? pi.getGstTotals() : GstHeaderTotals.zero();
            itcCgst = itcCgst.add(nz(g.getCgstAmount()));
            itcSgst = itcSgst.add(nz(g.getSgstAmount()));
            itcIgst = itcIgst.add(nz(g.getIgstAmount()));
        }

        Map<String, Object> gstr3b = new LinkedHashMap<>();
        gstr3b.put("gstin", resolveGstin(orgId));
        gstr3b.put("ret_period", retPeriod);
        gstr3b.put("sup_details", Map.of(
                "osup_det", Map.of(
                        "txval", outTxval,
                        "iamt", outIgst,
                        "camt", outCgst,
                        "samt", outSgst,
                        "csamt", BigDecimal.ZERO
                )
        ));
        gstr3b.put("itc_elg", Map.of(
                "itc_avl", List.of(Map.of(
                        "ty", "OTH",
                        "iamt", itcIgst,
                        "camt", itcCgst,
                        "samt", itcSgst,
                        "csamt", BigDecimal.ZERO
                ))
        ));
        return gstr3b;
    }

    @Override
    @Transactional(readOnly = true)
    public GspConfigDto getGspConfig(Long orgId) {
        requireOrg(orgId);
        return gstGspConfigRepository.findByOrganizationId(orgId)
                .map(c -> new GspConfigDto(
                        c.getProvider(),
                        c.getEnvironment(),
                        c.getApiBaseUrl(),
                        c.getClientId(),
                        c.getClientSecret() != null && !c.getClientSecret().isBlank(),
                        c.getGstin()
                ))
                .orElse(new GspConfigDto("SANDBOX", "SANDBOX", null, null, false, null));
    }

    @Override
    @Transactional
    public GspConfigDto saveGspConfig(Long orgId, SaveGspConfigRequest request) {
        requireOrg(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));
        GstGspConfig cfg = gstGspConfigRepository.findByOrganizationId(orgId)
                .orElseGet(() -> GstGspConfig.builder().organization(org).build());
        if (request.provider() != null && !request.provider().isBlank()) {
            cfg.setProvider(request.provider().trim().toUpperCase());
        }
        if (request.environment() != null && !request.environment().isBlank()) {
            cfg.setEnvironment(request.environment().trim().toUpperCase());
        }
        if (request.apiBaseUrl() != null && !request.apiBaseUrl().isBlank()) {
            validateGspBaseUrl(request.apiBaseUrl().trim());
            cfg.setApiBaseUrl(request.apiBaseUrl().trim());
        } else {
            cfg.setApiBaseUrl(null);
        }
        cfg.setClientId(request.clientId());
        if (request.clientSecret() != null && !request.clientSecret().isBlank()) {
            cfg.setClientSecret(request.clientSecret());
        }
        cfg.setGstin(request.gstin());
        GstGspConfig saved = gstGspConfigRepository.save(cfg);
        return new GspConfigDto(
                saved.getProvider(),
                saved.getEnvironment(),
                saved.getApiBaseUrl(),
                saved.getClientId(),
                saved.getClientSecret() != null && !saved.getClientSecret().isBlank(),
                saved.getGstin()
        );
    }

    private String resolveGstin(Long orgId) {
        return gstGspConfigRepository.findByOrganizationId(orgId)
                .map(GstGspConfig::getGstin)
                .map(String::trim)
                .filter(s -> s.length() == 15)
                .orElseThrow(() -> new IllegalArgumentException("Set your organization's 15-character GSTIN in GST settings before exporting returns"));
    }

    /** Registered buyer GSTIN, or null for unregistered (B2C) buyers. */
    private static String buyerGstin(Customer customer) {
        if (customer == null || customer.getTaxId() == null) return null;
        String gstin = customer.getTaxId().trim();
        return gstin.length() == 15 ? gstin : null;
    }

    private static YearMonth parseMonth(String month) {
        if (month == null || month.isBlank()) {
            return YearMonth.now();
        }
        try {
            return YearMonth.parse(month.trim());
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Invalid month format; expected YYYY-MM");
        }
    }

    private static BigDecimal nz(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    private static void validateGspBaseUrl(String url) {
        java.net.URI uri;
        try {
            uri = java.net.URI.create(url);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Invalid GSP API base URL");
        }
        String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
        boolean allowedHost = host.equals("api.cleartax.in") || host.endsWith(".cleartax.in")
                || host.equals("api.mastergst.com") || host.endsWith(".mastergst.com");
        if (!"https".equalsIgnoreCase(uri.getScheme()) || !allowedHost) {
            throw new IllegalArgumentException("GSP API base URL must use HTTPS on an allowlisted ClearTax or MasterGST host");
        }
    }

    private static void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }

    private static final class B2csAccum {
        final String pos;
        final BigDecimal rt;
        BigDecimal txval = BigDecimal.ZERO;
        BigDecimal cgst = BigDecimal.ZERO;
        BigDecimal sgst = BigDecimal.ZERO;
        BigDecimal igst = BigDecimal.ZERO;

        B2csAccum(String pos, BigDecimal rt) {
            this.pos = pos;
            this.rt = rt;
        }

        void add(BigDecimal tx, BigDecimal c, BigDecimal s, BigDecimal i) {
            txval = txval.add(tx);
            cgst = cgst.add(c);
            sgst = sgst.add(s);
            igst = igst.add(i);
        }
    }

    private static final class HsnAccum {
        final String hsn;
        final String uqc;
        BigDecimal qty = BigDecimal.ZERO;
        BigDecimal val = BigDecimal.ZERO;
        BigDecimal txval = BigDecimal.ZERO;
        BigDecimal camt = BigDecimal.ZERO;
        BigDecimal samt = BigDecimal.ZERO;
        BigDecimal iamt = BigDecimal.ZERO;

        HsnAccum(String hsn, String uqc) {
            this.hsn = hsn;
            this.uqc = uqc;
        }
    }
}
