package com.mandren.service.gst;

import com.mandren.entity.DispatchOrder;
import com.mandren.entity.GstGspConfig;
import com.mandren.entity.SalesInvoice;

import java.time.LocalDateTime;

/**
 * Pluggable GSP (GST Suvidha Provider) adapter supporting Sandbox, ClearTax, and MasterGST.
 */
public interface GstGspClient {

    record EinvoiceResult(
            String irn,
            String ackNumber,
            LocalDateTime ackDate,
            String signedQrCode
    ) {}

    record EwayBillResult(
            String ewayBillNumber,
            LocalDateTime validUntil
    ) {}

    EinvoiceResult generateEinvoice(SalesInvoice invoice, GstGspConfig config);

    void cancelEinvoice(SalesInvoice invoice, String reason, GstGspConfig config);

    EwayBillResult generateEwayBill(DispatchOrder dispatch, Integer distanceKm, GstGspConfig config);
}
