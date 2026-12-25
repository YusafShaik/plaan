package com.mandren.dto.response;

import com.mandren.entity.ApprovalState;
import com.mandren.entity.PurchaseRequisitionStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record PurchaseRequisitionResponse(
        Long id,
        String prNumber,
        String requestedBy,
        String department,
        LocalDate requiredByDate,
        Long receivingWarehouseId,
        String warehouseCode,
        String warehouseName,
        String notes,
        PurchaseRequisitionStatus status,
        ApprovalState approvalState,
        BigDecimal estimatedTotal,
        List<ItemLine> items,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
    public record ItemLine(
            Long id,
            Long itemId,
            String itemCode,
            String itemName,
            String hsnCode,
            BigDecimal quantity,
            BigDecimal estimatedUnitPrice,
            String unitOfMeasure,
            String notes
    ) {}
}
