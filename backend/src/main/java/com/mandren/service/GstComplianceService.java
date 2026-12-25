package com.mandren.service;

import com.mandren.dto.response.DispatchOrderResponse;
import com.mandren.dto.response.SalesInvoiceResponse;

import java.util.Map;

public interface GstComplianceService {

    record GspConfigDto(
            String provider,
            String environment,
            String apiBaseUrl,
            String clientId,
            boolean hasClientSecret,
            String gstin
    ) {}

    record SaveGspConfigRequest(
            String provider,
            String environment,
            String apiBaseUrl,
            String clientId,
            String clientSecret,
            String gstin
    ) {}

    record GenerateEwayBillRequest(
            String transporterId,
            String vehicleNumber,
            Integer distanceKm
    ) {}

    SalesInvoiceResponse generateEinvoice(Long orgId, Long invoiceId);

    SalesInvoiceResponse cancelEinvoice(Long orgId, Long invoiceId, String reason);

    DispatchOrderResponse generateEwayBill(Long orgId, Long dispatchId, GenerateEwayBillRequest request);

    Map<String, Object> exportGstr1(Long orgId, String month);

    Map<String, Object> exportGstr3b(Long orgId, String month);

    GspConfigDto getGspConfig(Long orgId);

    GspConfigDto saveGspConfig(Long orgId, SaveGspConfigRequest request);
}
