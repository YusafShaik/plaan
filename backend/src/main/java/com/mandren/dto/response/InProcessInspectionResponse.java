package com.mandren.dto.response;

import com.mandren.entity.IpqcDisposition;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record InProcessInspectionResponse(
        Long id,
        String inspectionNumber,
        Long productionOrderId,
        String orderNumber,
        Long operationId,
        int sequenceNo,
        String operationName,
        Long itemId,
        String itemCode,
        String itemName,
        LocalDate inspectionDate,
        BigDecimal sampleSize,
        BigDecimal inspectedQty,
        BigDecimal passedQty,
        BigDecimal failedQty,
        BigDecimal reworkQty,
        String checkpointParameters,
        String measuredValues,
        IpqcDisposition disposition,
        String inspectorName,
        String notes,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {}
