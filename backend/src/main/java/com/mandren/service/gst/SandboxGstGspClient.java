package com.mandren.service.gst;

import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import com.mandren.entity.DispatchOrder;
import com.mandren.entity.GstGspConfig;
import com.mandren.entity.SalesInvoice;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Map;

/**
 * Default pluggable GSP client.
 * Uses deterministic NIC-compliant responses in SANDBOX mode and HTTP POST to configured
 * ClearTax / MasterGST endpoints when PRODUCTION credentials and base URL are supplied.
 */
@Component
public class SandboxGstGspClient implements GstGspClient {

    public static final String SANDBOX_QR_PREFIX = "SANDBOX-NOT-VALID-FOR-TAX|";

    private static final DateTimeFormatter NIC_DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd");

    @Override
    public EinvoiceResult generateEinvoice(SalesInvoice invoice, GstGspConfig config) {
        if (isLiveProvider(config)) {
            return callLiveEinvoice(invoice, config);
        }
        requireNotMisconfiguredProduction(config);
        LocalDateTime now = LocalDateTime.now();
        String sellerGstin = config != null && config.getGstin() != null && !config.getGstin().isBlank()
                ? config.getGstin() : "UNREGISTERED";
        String buyerGstin = invoice.getCustomer() != null && invoice.getCustomer().getTaxId() != null
                ? invoice.getCustomer().getTaxId() : "URP";
        String irnSeed = sellerGstin + "|" + invoice.getInvoiceNumber() + "|" + invoice.getInvoiceDate() + "|" + invoice.getOrganization().getId();
        String irn = sha256Hex(irnSeed);
        String ackNo = String.format("1%014d", Math.floorMod((long) irn.hashCode(), 100_000_000_000_000L));
        String qrPayload = SANDBOX_QR_PREFIX + "NIC-EINVOICE|IRN=" + irn
                + "|SellerGstin=" + sellerGstin
                + "|BuyerGstin=" + buyerGstin
                + "|DocNo=" + invoice.getInvoiceNumber()
                + "|DocDt=" + (invoice.getInvoiceDate() != null ? invoice.getInvoiceDate().format(NIC_DATE) : "")
                + "|TotInvVal=" + invoice.getTotalAmount()
                + "|AckNo=" + ackNo;
        return new EinvoiceResult(irn, ackNo, now, qrPayload);
    }

    @Override
    public void cancelEinvoice(SalesInvoice invoice, String reason, GstGspConfig config) {
        if (isLiveProvider(config)) {
            RestClient.create(config.getApiBaseUrl())
                    .post()
                    .uri("/einvoice/cancel")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Client-Id", nonNull(config.getClientId()))
                    .header("X-Client-Secret", nonNull(config.getClientSecret()))
                    .body(Map.of("Irn", nonNull(invoice.getIrn()), "CnlRsn", "1", "CnlRem", nonNull(reason)))
                    .retrieve()
                    .toBodilessEntity();
        }
    }

    @Override
    public EwayBillResult generateEwayBill(DispatchOrder dispatch, Integer distanceKm, GstGspConfig config) {
        if (isLiveProvider(config)) {
            return callLiveEwayBill(dispatch, distanceKm, config);
        }
        requireNotMisconfiguredProduction(config);
        LocalDateTime now = LocalDateTime.now();
        int dist = distanceKm != null && distanceKm > 0 ? distanceKm : 150;
        // NIC rule: 1 day per 200 km (minimum 1 day)
        long validDays = Math.max(1, (long) Math.ceil(dist / 200.0));
        String seed = dispatch.getOrganization().getId() + "|" + dispatch.getDispatchNumber() + "|" + dispatch.getDispatchDate();
        String hash = sha256Hex(seed);
        long numeric = Math.abs(Long.parseUnsignedLong(hash.substring(0, 12), 16)) % 900_000_000_000L + 100_000_000_000L;
        return new EwayBillResult(String.valueOf(numeric), now.plusDays(validDays));
    }

    private void requireNotMisconfiguredProduction(GstGspConfig config) {
        if (config != null && "PRODUCTION".equalsIgnoreCase(config.getEnvironment())) {
            throw new IllegalArgumentException(
                    "PRODUCTION GST needs provider CLEARTAX or MASTERGST and an API base URL; refusing to issue a sandbox IRN");
        }
    }

    private boolean isLiveProvider(GstGspConfig config) {
        return config != null
                && "PRODUCTION".equalsIgnoreCase(config.getEnvironment())
                && config.getApiBaseUrl() != null && !config.getApiBaseUrl().isBlank()
                && ("CLEARTAX".equalsIgnoreCase(config.getProvider()) || "MASTERGST".equalsIgnoreCase(config.getProvider()));
    }

    @SuppressWarnings("unchecked")
    private EinvoiceResult callLiveEinvoice(SalesInvoice invoice, GstGspConfig config) {
        // shortcut: live ClearTax/MasterGST adapter posts minimal NIC schema; extend payload if provider requires custom fields.
        Map<String, Object> body = Map.of(
                "DocNo", invoice.getInvoiceNumber(),
                "DocDt", invoice.getInvoiceDate() != null ? invoice.getInvoiceDate().format(NIC_DATE) : "",
                "TotInvVal", invoice.getTotalAmount()
        );
        Map<String, Object> res = RestClient.create(config.getApiBaseUrl())
                .post()
                .uri("/einvoice/generate")
                .contentType(MediaType.APPLICATION_JSON)
                .header("X-Client-Id", nonNull(config.getClientId()))
                .header("X-Client-Secret", nonNull(config.getClientSecret()))
                .body(body)
                .retrieve()
                .body(Map.class);
        if (res == null || res.get("Irn") == null) {
            throw new IllegalStateException("GSP provider did not return an IRN");
        }
        return new EinvoiceResult(
                String.valueOf(res.get("Irn")),
                String.valueOf(res.getOrDefault("AckNo", "")),
                LocalDateTime.now(),
                String.valueOf(res.getOrDefault("SignedQRCode", ""))
        );
    }

    @SuppressWarnings("unchecked")
    private EwayBillResult callLiveEwayBill(DispatchOrder dispatch, Integer distanceKm, GstGspConfig config) {
        Map<String, Object> body = Map.of(
                "docNo", dispatch.getDispatchNumber(),
                "transporterId", nonNull(dispatch.getTransporterId()),
                "vehicleNo", nonNull(dispatch.getVehicleNumber()),
                "transDistance", distanceKm != null ? distanceKm : 150
        );
        Map<String, Object> res = RestClient.create(config.getApiBaseUrl())
                .post()
                .uri("/ewaybill/generate")
                .contentType(MediaType.APPLICATION_JSON)
                .header("X-Client-Id", nonNull(config.getClientId()))
                .header("X-Client-Secret", nonNull(config.getClientSecret()))
                .body(body)
                .retrieve()
                .body(Map.class);
        if (res == null || res.get("ewayBillNo") == null) {
            throw new IllegalStateException("GSP provider did not return an e-Way Bill number");
        }
        return new EwayBillResult(String.valueOf(res.get("ewayBillNo")), LocalDateTime.now().plusDays(1));
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private static String nonNull(String s) {
        return s != null ? s : "";
    }
}
