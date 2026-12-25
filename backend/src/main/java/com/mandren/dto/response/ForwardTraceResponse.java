package com.mandren.dto.response;

import com.mandren.entity.StockSerialStatus;

import java.time.LocalDate;
import java.util.List;

public record ForwardTraceResponse(
        String queryLotOrSerial,
        List<OriginReceipt> originReceipts,
        List<AffectedOrder> productionOrders,
        List<AffectedSerial> finishedGoodSerials,
        List<CustomerShipment> dispatches
) {
    public record OriginReceipt(
            Long grnId,
            String grnNumber,
            LocalDate receiptDate,
            String supplierName,
            String itemCode,
            String itemName,
            String lotCode
    ) {}

    public record AffectedOrder(
            Long productionOrderId,
            String orderNumber,
            LocalDate orderDate,
            String productCode,
            String productName,
            String status
    ) {}

    public record AffectedSerial(
            Long serialId,
            String serialNumber,
            String itemCode,
            String itemName,
            StockSerialStatus status,
            String orderNumber,
            String customerName,
            String dispatchNumber
    ) {}

    public record CustomerShipment(
            Long dispatchId,
            String dispatchNumber,
            LocalDate dispatchDate,
            Long customerId,
            String customerName,
            List<String> serialNumbers
    ) {}
}
