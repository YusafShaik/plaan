package com.mandren.dto.response;

import com.mandren.entity.CycleCountStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record CycleCountResponse(
        Long id,
        String countNumber,
        Long warehouseId,
        String warehouseCode,
        String warehouseName,
        String zone,
        String abcClass,
        LocalDate countDate,
        CycleCountStatus status,
        String notes,
        String approvedBy,
        Long postedAdjustmentId,
        String postedAdjustmentNumber,
        int totalLines,
        int varianceLines,
        BigDecimal totalVarianceValue,
        LocalDateTime createdAt,
        List<CycleCountItemResponse> items
) {
    public record CycleCountItemResponse(
            Long id,
            Long itemId,
            String itemCode,
            String itemName,
            String unitOfMeasure,
            Long binId,
            String zone,
            String rack,
            String binCode,
            String abcClass,
            BigDecimal systemQty,
            BigDecimal countedQty,
            BigDecimal varianceQty,
            BigDecimal unitCostSnapshot,
            BigDecimal varianceValue,
            String notes
    ) {}
}
