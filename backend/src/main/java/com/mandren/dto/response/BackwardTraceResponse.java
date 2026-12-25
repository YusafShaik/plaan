package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record BackwardTraceResponse(
        StockSerialResponse finishedGoodSerial,
        String sourceMoNumber,
        LocalDate sourceMoDate,
        String customerName,
        String dispatchNumber,
        LocalDate dispatchDate,
        List<ComponentNode> components
) {
    public record ComponentNode(
            Long componentItemId,
            String componentItemCode,
            String componentItemName,
            String componentSerialNumber,
            String componentLotCode,
            BigDecimal quantityUsed,
            Long sourceGrnId,
            String sourceGrnNumber,
            String supplierName,
            LocalDate receiptDate
    ) {}
}
